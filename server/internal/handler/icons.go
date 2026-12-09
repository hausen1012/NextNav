package handler

import (
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"nextnav/internal/httpx"
	"nextnav/internal/service"
	"nextnav/internal/slogx"
)

// UploadLinkIcon replaces a link's icon with a user-supplied image.
func (a *API) UploadLinkIcon(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(r)
	if !ok {
		httpx.Fail(w, http.StatusNotFound, "not_found", "链接不存在")
		return
	}

	limit := a.Service.IconMaxBytes()
	r.Body = http.MaxBytesReader(w, r.Body, limit+1024)
	if err := r.ParseMultipartForm(limit); err != nil {
		httpx.Fail(w, http.StatusBadRequest, "file_too_large", uploadLimitMessage(limit))
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		httpx.Fail(w, http.StatusBadRequest, "bad_request", "请上传文件 (file 字段)")
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, limit+1))
	if err != nil {
		httpx.Fail(w, http.StatusBadRequest, "bad_request", "读取上传文件失败")
		return
	}

	d, err := a.Service.SaveLinkIconUpload(id, data, header.Filename)
	switch {
	case errors.Is(err, service.ErrNotFound):
		httpx.Fail(w, http.StatusNotFound, "not_found", "链接不存在")
	case errors.Is(err, service.ErrImageTooLarge):
		httpx.Fail(w, http.StatusBadRequest, "file_too_large", uploadLimitMessage(limit))
	case errors.Is(err, service.ErrInvalidImageType):
		httpx.Fail(w, http.StatusBadRequest, "invalid_type", "仅支持 PNG、JPEG、WebP、ICO、SVG、GIF、BMP 或 AVIF 格式的图片")
	case err != nil:
		slogx.Error("上传自定义链接图标失败", "linkId", id, "filename", header.Filename, "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "保存图标失败")
	default:
		slogx.Debug("上传链接图标成功", "linkId", id, "filename", header.Filename)
		httpx.JSON(w, http.StatusOK, d)
	}
}

// ClearLinkIcon removes a link's custom icon so the card falls back to the
// letter placeholder.
func (a *API) ClearLinkIcon(w http.ResponseWriter, r *http.Request) {
	id, ok := parseID(r)
	if !ok {
		httpx.Fail(w, http.StatusNotFound, "not_found", "链接不存在")
		return
	}
	d, err := a.Service.SetLinkIcon(id, nil)
	if errors.Is(err, service.ErrNotFound) {
		httpx.Fail(w, http.StatusNotFound, "not_found", "链接不存在")
		return
	}
	if err != nil {
		slogx.Error("清除链接自定义图标失败", "linkId", id, "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "清除图标失败")
		return
	}
	slogx.Debug("清除链接自定义图标成功", "linkId", id)
	httpx.JSON(w, http.StatusOK, d)
}

// ListIcons 返回本地图标文件、体积与数据库引用情况。
func (a *API) ListIcons(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page := 1
	if p, err := strconv.Atoi(q.Get("page")); err == nil && p >= 1 {
		page = p
	}
	pageSize := 10
	if ps, err := strconv.Atoi(q.Get("pageSize")); err == nil && ps >= 1 && ps <= 200 {
		pageSize = ps
	}

	data, err := a.Service.ListIcons(service.IconListQuery{
		Page:     page,
		PageSize: pageSize,
		Keyword:  q.Get("keyword"),
		Kind:     q.Get("kind"),
		Usage:    q.Get("usage"),
	})
	if err != nil {
		slogx.Error("列出图标文件失败", "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "读取图标列表失败")
		return
	}
	httpx.JSON(w, http.StatusOK, data)
}

// PreviewIcon 输出受管理图标文件的内容，供管理端预览。
func (a *API) PreviewIcon(w http.ResponseWriter, r *http.Request) {
	full, _, ok := a.Service.ManagedIconPath(r.URL.Query().Get("path"))
	if !ok {
		httpx.Fail(w, http.StatusBadRequest, "invalid_path", "无效的图标路径")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	setIconResponseHeaders(w, full)
	http.ServeFile(w, r, full)
}

// DeleteManagedIcon 删除单个图标文件，被引用的文件不允许删除。
func (a *API) DeleteManagedIcon(w http.ResponseWriter, r *http.Request) {
	rel := r.URL.Query().Get("path")
	bytes, err := a.Service.DeleteManagedIcon(rel)
	switch {
	case errors.Is(err, service.ErrInvalidIconPath):
		httpx.Fail(w, http.StatusBadRequest, "invalid_path", "无效的图标路径")
	case errors.Is(err, service.ErrIconReferenced):
		httpx.Fail(w, http.StatusConflict, "icon_referenced", "该图标仍被引用，请先移除引用后再删除")
	case err != nil:
		slogx.Error("删除图标文件失败", "path", rel, "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "删除图标文件失败")
	default:
		slogx.Debug("删除图标文件成功", "path", rel, "bytes", bytes)
		httpx.JSON(w, http.StatusOK, map[string]any{"removed": true, "bytes": bytes})
	}
}

// PurgeOrphanIcons deletes cached icon files that no row references.
func (a *API) PurgeOrphanIcons(w http.ResponseWriter, r *http.Request) {
	removed, bytes, err := a.Service.PurgeOrphanIcons()
	if err != nil {
		slogx.Error("清理孤立图标失败", "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "清理图标缓存失败")
		return
	}
	slogx.Debug("清理孤立图标完成", "removed", removed, "bytes", bytes)
	httpx.JSON(w, http.StatusOK, map[string]any{"removed": removed, "bytes": bytes})
}

// PurgeFaviconCache 清空可重新抓取的域名图标缓存。
func (a *API) PurgeFaviconCache(w http.ResponseWriter, r *http.Request) {
	removed, bytes, err := a.Service.ClearFaviconCache()
	if err != nil {
		slogx.Error("清理 favicon 缓存失败", "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "清理 favicon 缓存失败")
		return
	}
	slogx.Debug("清理 favicon 缓存完成", "removed", removed, "bytes", bytes)
	httpx.JSON(w, http.StatusOK, map[string]any{"removed": removed, "bytes": bytes})
}

// uploadLimitMessage 返回带当前上限的文件超限提示。
func uploadLimitMessage(limit int64) string {
	return "文件大小不能超过 " + formatMegabytes(limit)
}

// formatMegabytes 以 MB 为单位输出字节数，整数值不带小数。
func formatMegabytes(bytes int64) string {
	return strconv.FormatFloat(float64(bytes)/(1024*1024), 'f', -1, 64) + "MB"
}

// iconContentType 返回受支持图标扩展名对应的 MIME 类型。
func iconContentType(path string) string {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	case ".svg":
		return "image/svg+xml"
	case ".gif":
		return "image/gif"
	case ".bmp":
		return "image/bmp"
	case ".avif":
		return "image/avif"
	default:
		return "image/x-icon"
	}
}

// setIconResponseHeaders 设置图标 MIME 与安全响应头，SVG 额外禁用脚本执行。
func setIconResponseHeaders(w http.ResponseWriter, path string) {
	w.Header().Set("Content-Type", iconContentType(path))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if strings.EqualFold(filepath.Ext(path), ".svg") {
		w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'")
	}
}

// ServeIcon serves cached icons from data/icons with immutable caching.
// Only paths that resolve inside the icons directory are served.
func (a *API) ServeIcon(w http.ResponseWriter, r *http.Request) {
	rel := strings.TrimPrefix(r.URL.Path, "/icons/")
	if rel == "" || strings.Contains(rel, "..") || !strings.HasPrefix(rel, "asset/") {
		http.NotFound(w, r)
		return
	}
	full := filepath.Join(a.Service.DataDir(), "icons", filepath.FromSlash(rel))

	// Defense in depth: confirm the resolved path stays under the icons dir.
	base := filepath.Join(a.Service.DataDir(), "icons")
	absBase, err1 := filepath.Abs(base)
	absFull, err2 := filepath.Abs(full)
	if err1 != nil || err2 != nil || !strings.HasPrefix(absFull, absBase+string(os.PathSeparator)) {
		http.NotFound(w, r)
		return
	}

	info, err := os.Stat(absFull)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	setIconResponseHeaders(w, absFull)
	http.ServeFile(w, r, absFull)
}

// ServeFavicon fetches or serves cached favicon for the specified domain.
// Example paths: /api/favicon/www.baidu.com.ico, /api/favicon/github.com.png, /api/favicon/example.com
func (a *API) ServeFavicon(w http.ResponseWriter, r *http.Request) {
	raw := strings.TrimPrefix(r.URL.Path, "/api/favicon/")
	raw = strings.TrimSpace(raw)
	if raw == "" {
		httpx.Fail(w, http.StatusBadRequest, "invalid_domain", "缺少目标域名")
		return
	}

	// Strip optional image extension.
	lower := strings.ToLower(raw)
	for _, ext := range []string{".ico", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".bmp", ".avif"} {
		if strings.HasSuffix(lower, ext) {
			raw = raw[:len(raw)-len(ext)]
			break
		}
	}

	domain, err := service.CleanDomain(raw)
	if err != nil {
		httpx.Fail(w, http.StatusBadRequest, "invalid_domain", "无效的域名格式")
		return
	}

	iconPath, err := a.Service.GetOrFetchFavicon(r.Context(), domain)
	if err != nil {
		slogx.Warn("获取网站图标未找到", "domain", domain, "err", err)
		// 失败结果同样缓存到冷却期结束，避免刷新时重跑整条抓取链路。
		w.Header().Set("Cache-Control", "private, max-age="+strconv.Itoa(int(service.FaviconRetryDelay.Seconds())))
		http.NotFound(w, r)
		return
	}

	full := filepath.Join(a.Service.DataDir(), filepath.FromSlash(iconPath))
	info, err := os.Stat(full)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	w.Header().Set("Cache-Control", "private, max-age=86400")
	setIconResponseHeaders(w, full)
	http.ServeFile(w, r, full)
}
