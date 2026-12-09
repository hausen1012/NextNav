package service

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"nextnav/internal/slogx"
	"nextnav/internal/store"
)

var (
	ErrInvalidImageType = errors.New("invalid image type")
	ErrImageTooLarge    = errors.New("image exceeds size limit")
	ErrIconReferenced   = errors.New("icon is still referenced")
)

const (
	iconSourceUpload = "upload"
	iconSourceFetch  = "fetched"
)

// supportedIconExts 列出图标上传与管理链路共用的格式白名单。
var supportedIconExts = []string{".png", ".jpg", ".jpeg", ".webp", ".ico", ".svg", ".gif", ".bmp", ".avif"}

func isSupportedIconExt(ext string) bool {
	for _, candidate := range supportedIconExts {
		if ext == candidate {
			return true
		}
	}
	return false
}

// DetectImageType 按魔数、MIME 与扩展名识别图标格式，返回规范扩展名。
func DetectImageType(data []byte, filename string) (string, error) {
	if len(data) == 0 {
		return "", ErrInvalidImageType
	}

	// 1. Magic numbers
	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if len(data) >= 8 && data[0] == 0x89 && data[1] == 0x50 && data[2] == 0x4E && data[3] == 0x47 {
		return ".png", nil
	}
	// JPEG: FF D8 FF
	if len(data) >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF {
		return ".jpg", nil
	}
	// WEBP: RIFF....WEBP
	if len(data) >= 12 && string(data[0:4]) == "RIFF" && string(data[8:12]) == "WEBP" {
		return ".webp", nil
	}
	// ICO: 00 00 01 00
	if len(data) >= 4 && data[0] == 0x00 && data[1] == 0x00 && data[2] == 0x01 && data[3] == 0x00 {
		return ".ico", nil
	}
	// GIF: GIF87a / GIF89a
	if len(data) >= 6 && (string(data[:6]) == "GIF87a" || string(data[:6]) == "GIF89a") {
		return ".gif", nil
	}
	// BMP: BM
	if len(data) >= 2 && data[0] == 'B' && data[1] == 'M' {
		return ".bmp", nil
	}
	// AVIF: 偏移 4 处 ftyp，偏移 8 处 avif / avis 品牌。
	if len(data) >= 12 && string(data[4:8]) == "ftyp" &&
		(string(data[8:12]) == "avif" || string(data[8:12]) == "avis") {
		return ".avif", nil
	}
	// SVG: XML 声明或根元素开头，且包含 <svg 标签。
	trimmed := bytes.TrimSpace(data)
	if (bytes.HasPrefix(trimmed, []byte("<?xml")) && bytes.Contains(trimmed, []byte("<svg"))) ||
		bytes.HasPrefix(trimmed, []byte("<svg")) {
		return ".svg", nil
	}

	// 2. MIME sniffing
	ct := http.DetectContentType(data)
	if strings.Contains(ct, "png") {
		return ".png", nil
	}
	if strings.Contains(ct, "jpeg") {
		return ".jpg", nil
	}
	if strings.Contains(ct, "webp") {
		return ".webp", nil
	}
	if strings.Contains(ct, "x-icon") || strings.Contains(ct, "vnd.microsoft.icon") {
		return ".ico", nil
	}
	if strings.Contains(ct, "gif") {
		return ".gif", nil
	}
	if strings.Contains(ct, "bmp") {
		return ".bmp", nil
	}
	if strings.Contains(ct, "avif") {
		return ".avif", nil
	}
	if strings.Contains(ct, "xml") && bytes.Contains(data, []byte("<svg")) {
		return ".svg", nil
	}

	// 3. Fallback to extension check
	ext := strings.ToLower(filepath.Ext(filename))
	if isSupportedIconExt(ext) {
		if ext == ".jpeg" {
			ext = ".jpg"
		}
		return ext, nil
	}

	return "", ErrInvalidImageType
}

// IconMaxBytes 返回当前生效的图标大小上限，供上传链路校验请求体。
func (s *Service) IconMaxBytes() int64 {
	policy, _ := s.fetchRuntime()
	return policy.IconMaxBytes
}

// validateIconContent 校验大小限制并返回规范化扩展名。
func (s *Service) validateIconContent(data []byte, filename string) (string, error) {
	policy, _ := s.fetchRuntime()
	if int64(len(data)) > policy.IconMaxBytes {
		return "", ErrImageTooLarge
	}
	return DetectImageType(data, filename)
}

// writeFileAtomic 先写同目录临时文件再重命名，避免读取到半截文件。
func writeFileAtomic(fullPath string, data []byte) error {
	dir := filepath.Dir(fullPath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}

	tmp, err := os.CreateTemp(dir, ".tmp-*")
	if err != nil {
		return err
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)

	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if err := os.Chmod(tmpPath, 0o644); err != nil {
		return err
	}
	return os.Rename(tmpPath, fullPath)
}

// SaveIconContent stores image data under icons/asset/ab/cd/abcdef0123456789.<ext>
func (s *Service) SaveIconContent(data []byte, filename string) (string, error) {
	ext, err := s.validateIconContent(data, filename)
	if err != nil {
		return "", err
	}

	sum := sha256.Sum256(data)
	hashStr := hex.EncodeToString(sum[:])
	p1 := hashStr[:2]
	p2 := hashStr[2:4]
	fn := hashStr[:16] + ext

	fullPath := filepath.Join(s.DataDir(), "icons", "asset", p1, p2, fn)
	if err := writeFileAtomic(fullPath, data); err != nil {
		slogx.Error("写入图标文件失败", "path", fullPath, "err", err)
		return "", fmt.Errorf("write icon: %w", err)
	}

	relPath := filepath.ToSlash(filepath.Join("icons", "asset", p1, p2, fn))
	slogx.Debug("保存图标文件成功", "path", relPath, "bytes", len(data))
	return relPath, nil
}

// iconFilePath resolves a stored icon path to an absolute path inside data/icons/asset.
// It returns ok=false for anything that is not a plain path under icons/asset.
func (s *Service) iconFilePath(relPath string) (string, bool) {
	relPath = strings.TrimSpace(filepath.ToSlash(relPath))
	if relPath == "" || strings.Contains(relPath, "..") || !strings.HasPrefix(relPath, "icons/asset/") {
		return "", false
	}
	full := filepath.Join(s.DataDir(), filepath.FromSlash(relPath))
	return full, true
}

// isURLOrWebPath checks if the given raw icon string is an external URL, data URL or API endpoint.
func isURLOrWebPath(s string) bool {
	return strings.HasPrefix(s, "http://") ||
		strings.HasPrefix(s, "https://") ||
		strings.HasPrefix(s, "data:") ||
		strings.HasPrefix(s, "/api/") ||
		strings.HasPrefix(s, "/")
}

// resolveStoredIcon validates an incoming icon path. Empty (or nil) clears the
// icon; otherwise it can be an external URL, API path, or an existing file inside data/icons/asset.
// It returns the normalized path/URL.
func (s *Service) resolveStoredIcon(raw *string) (*string, error) {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return nil, nil
	}
	v := strings.TrimSpace(*raw)
	if isURLOrWebPath(v) {
		return &v, nil
	}
	full, ok := s.iconFilePath(v)
	if !ok {
		return nil, ErrInvalidIconPath
	}
	if info, err := os.Stat(full); err != nil || info.IsDir() {
		return nil, ErrInvalidIconPath
	}
	p := filepath.ToSlash(v)
	return &p, nil
}

// SetLinkIcon points a link at a stored icon file, or clears it when iconPath
// is nil. Arbitrary values are rejected so the database cannot reference files
// outside the icon store.
func (s *Service) SetLinkIcon(linkID int64, iconPath *string) (*LinkDTO, error) {
	return s.applyLinkIcon(linkID, iconPath, iconSourceUpload)
}

// applyLinkIcon writes the icon and recycles the previous file when it is no
// longer referenced.
func (s *Service) applyLinkIcon(linkID int64, iconPath *string, source string) (*LinkDTO, error) {
	cur, err := s.store.GetLink(linkID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	newPath, err := s.resolveStoredIcon(iconPath)
	if err != nil {
		return nil, err
	}

	var src *string
	if newPath != nil {
		src = &source
	}
	if err := s.store.SetLinkIcon(linkID, newPath, src); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if cur.IconPath != nil && (newPath == nil || *newPath != *cur.IconPath) {
		s.CleanupIconIfUnreferenced(*cur.IconPath)
	}
	return s.GetLinkDTO(linkID)
}

// SaveLinkIconUpload stores an uploaded icon and attaches it to the link.
func (s *Service) SaveLinkIconUpload(linkID int64, data []byte, filename string) (*LinkDTO, error) {
	relPath, err := s.SaveIconContent(data, filename)
	if err != nil {
		return nil, err
	}
	return s.applyLinkIcon(linkID, &relPath, iconSourceUpload)
}

// CleanupIconIfUnreferenced removes the icon file when no link, category or
// site logo points at it any more.
func (s *Service) CleanupIconIfUnreferenced(relPath string) {
	if strings.TrimSpace(relPath) == "" {
		return
	}
	if !strings.HasPrefix(filepath.ToSlash(relPath), "icons/asset/") {
		return
	}
	n, err := s.store.CountIconReferences(relPath)
	if err != nil || n > 0 {
		return
	}
	s.removeIconFile(relPath)
}

func (s *Service) removeIconFile(relPath string) {
	full, ok := s.iconFilePath(relPath)
	if !ok {
		return
	}
	if err := os.Remove(full); err != nil && !os.IsNotExist(err) {
		slogx.Warn("remove icon file", "path", relPath, "err", err)
	}
}

// IconFileDTO 描述一个本地图标文件及其引用情况。
type IconFileDTO struct {
	Path string       `json:"path"`
	URL  string       `json:"url"`
	Size int64        `json:"size"`
	Kind string       `json:"kind"`
	Refs []IconRefDTO `json:"refs"`
}

// IconRefDTO 描述引用图标的数据库记录。
type IconRefDTO struct {
	Kind string `json:"kind"`
	ID   int64  `json:"id,omitempty"`
	Name string `json:"name"`
}

// IconStorageDTO 汇总一类图标目录的文件数、体积与可回收空间。
type IconStorageDTO struct {
	Files       int   `json:"files"`
	Bytes       int64 `json:"bytes"`
	OrphanFiles int   `json:"orphanFiles"`
	OrphanBytes int64 `json:"orphanBytes"`
}

// IconListQuery 是图标列表的查询条件。
type IconListQuery struct {
	Page     int
	PageSize int
	Keyword  string
	Kind     string
	Usage    string
}

// IconOverviewDTO 是图标管理页的数据集合。
type IconOverviewDTO struct {
	Items        []IconFileDTO  `json:"items"`
	Total        int            `json:"total"`
	Page         int            `json:"page"`
	PageSize     int            `json:"pageSize"`
	Icons        IconStorageDTO `json:"icons"`
	FaviconCache IconStorageDTO `json:"faviconCache"`
}

// ListIcons 扫描图标目录并结合数据库引用生成管理列表。
// 统计信息始终基于全量文件，搜索、筛选与分页仅影响 Items。
func (s *Service) ListIcons(q IconListQuery) (IconOverviewDTO, error) {
	if q.Page < 1 {
		q.Page = 1
	}
	if q.PageSize < 1 {
		q.PageSize = 10
	}
	if q.PageSize > 200 {
		q.PageSize = 200
	}
	if q.Kind == "" {
		q.Kind = "all"
	}
	if q.Usage == "" {
		q.Usage = "all"
	}

	refs, err := s.store.ListIconReferences()
	if err != nil {
		return IconOverviewDTO{}, err
	}
	out := IconOverviewDTO{
		Items:    []IconFileDTO{},
		Page:     q.Page,
		PageSize: q.PageSize,
	}
	dirs := []struct {
		name string
		kind string
	}{
		{name: "icons/asset", kind: "icon"},
		{name: "icons/favicon", kind: "favicon"},
	}
	allItems := []IconFileDTO{}
	for _, dir := range dirs {
		storage := &out.Icons
		if dir.kind == "favicon" {
			storage = &out.FaviconCache
		}
		base := filepath.Join(s.DataDir(), dir.name)
		err := filepath.WalkDir(base, func(path string, d os.DirEntry, walkErr error) error {
			if walkErr != nil {
				if os.IsNotExist(walkErr) {
					return nil
				}
				return walkErr
			}
			if d.IsDir() || strings.HasPrefix(d.Name(), ".tmp-") {
				return nil
			}
			info, err := d.Info()
			if err != nil {
				return nil
			}
			rel, err := filepath.Rel(s.DataDir(), path)
			if err != nil {
				return nil
			}
			rel = filepath.ToSlash(rel)

			item := IconFileDTO{Path: rel, Size: info.Size(), Kind: dir.kind, Refs: []IconRefDTO{}}
			if dir.kind == "icon" {
				item.URL = "/" + rel
				for _, ref := range refs[rel] {
					item.Refs = append(item.Refs, IconRefDTO{Kind: ref.Kind, ID: ref.ID, Name: ref.Name})
				}
			}
			if len(item.Refs) == 0 {
				storage.OrphanFiles++
				storage.OrphanBytes += info.Size()
			}
			storage.Files++
			storage.Bytes += info.Size()
			allItems = append(allItems, item)
			return nil
		})
		if err != nil && !os.IsNotExist(err) {
			return IconOverviewDTO{}, err
		}
	}
	sort.Slice(allItems, func(i, j int) bool {
		if allItems[i].Kind != allItems[j].Kind {
			return allItems[i].Kind < allItems[j].Kind
		}
		return allItems[i].Path < allItems[j].Path
	})

	keyword := strings.ToLower(strings.TrimSpace(q.Keyword))
	filtered := make([]IconFileDTO, 0, len(allItems))
	for _, item := range allItems {
		if q.Kind != "all" && item.Kind != q.Kind {
			continue
		}
		if q.Usage == "orphan" && len(item.Refs) > 0 {
			continue
		}
		if q.Usage == "referenced" && len(item.Refs) == 0 {
			continue
		}
		if keyword != "" {
			matched := strings.Contains(strings.ToLower(item.Path), keyword)
			if !matched {
				for _, ref := range item.Refs {
					if strings.Contains(strings.ToLower(ref.Name), keyword) {
						matched = true
						break
					}
				}
			}
			if !matched {
				continue
			}
		}
		filtered = append(filtered, item)
	}

	out.Total = len(filtered)
	start := (q.Page - 1) * q.PageSize
	if start < out.Total {
		end := start + q.PageSize
		if end > out.Total {
			end = out.Total
		}
		out.Items = filtered[start:end]
	}
	return out, nil
}

// ManagedIconPath 校验相对路径并返回文件绝对路径与类型（icon / favicon）。
func (s *Service) ManagedIconPath(rel string) (string, string, bool) {
	rel = strings.TrimSpace(filepath.ToSlash(rel))
	if rel == "" || filepath.IsAbs(rel) || strings.Contains(rel, "..") {
		return "", "", false
	}
	kind := ""
	switch {
	case strings.HasPrefix(rel, "icons/asset/"):
		kind = "icon"
	case strings.HasPrefix(rel, "icons/favicon/"):
		kind = "favicon"
	default:
		return "", "", false
	}
	if !isSupportedIconExt(strings.ToLower(filepath.Ext(rel))) {
		return "", "", false
	}

	full := filepath.Join(s.DataDir(), filepath.FromSlash(rel))
	base := filepath.Join(s.DataDir(), strings.Join(strings.SplitN(rel, "/", 3)[:2], "/"))
	absFull, err1 := filepath.Abs(full)
	absBase, err2 := filepath.Abs(base)
	if err1 != nil || err2 != nil || !strings.HasPrefix(absFull, absBase+string(os.PathSeparator)) {
		return "", "", false
	}
	info, err := os.Stat(absFull)
	if err != nil || info.IsDir() {
		return "", "", false
	}
	return absFull, kind, true
}

// DeleteManagedIcon 删除单个本地图标文件；仍被引用的图标文件不允许删除。
func (s *Service) DeleteManagedIcon(rel string) (int64, error) {
	full, kind, ok := s.ManagedIconPath(rel)
	if !ok {
		return 0, ErrInvalidIconPath
	}
	rel = filepath.ToSlash(strings.TrimSpace(rel))
	if kind == "icon" {
		n, err := s.store.CountIconReferences(rel)
		if err != nil {
			return 0, err
		}
		if n > 0 {
			return 0, ErrIconReferenced
		}
	}
	info, err := os.Stat(full)
	if err != nil {
		return 0, err
	}
	size := info.Size()
	if err := os.Remove(full); err != nil {
		return 0, err
	}
	s.removeEmptyIconDirs(filepath.Dir(full))
	return size, nil
}

// ClearFaviconCache 清空域名 favicon 缓存，缓存可随时重新抓取。
func (s *Service) ClearFaviconCache() (int, int64, error) {
	base := filepath.Join(s.DataDir(), "icons", "favicon")
	var removed int
	var bytes int64
	err := filepath.WalkDir(base, func(path string, d os.DirEntry, walkErr error) error {
		if walkErr != nil {
			if os.IsNotExist(walkErr) {
				return nil
			}
			return walkErr
		}
		if d.IsDir() || strings.HasPrefix(d.Name(), ".tmp-") {
			return nil
		}
		if info, err := d.Info(); err == nil {
			bytes += info.Size()
		}
		if err := os.Remove(path); err != nil {
			slogx.Warn("清理 favicon 缓存失败", "path", path, "err", err)
			return nil
		}
		removed++
		return nil
	})
	if err != nil && !os.IsNotExist(err) {
		return removed, bytes, err
	}
	s.removeEmptyIconDirs(base)
	return removed, bytes, nil
}

// PurgeOrphanIcons 删除未被引用的图标文件，返回删除数量与释放的字节数。
func (s *Service) PurgeOrphanIcons() (int, int64, error) {
	referenced, err := s.store.ListIconPaths()
	if err != nil {
		return 0, 0, err
	}
	keep := make(map[string]struct{}, len(referenced))
	for _, p := range referenced {
		keep[filepath.ToSlash(filepath.Clean(p))] = struct{}{}
	}

	base := filepath.Join(s.DataDir(), "icons", "asset")
	var removed int
	var bytes int64
	err = filepath.WalkDir(base, func(path string, d os.DirEntry, walkErr error) error {
		if walkErr != nil {
			if os.IsNotExist(walkErr) {
				return nil
			}
			return walkErr
		}
		if d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(s.DataDir(), path)
		if err != nil {
			return nil
		}
		rel = filepath.ToSlash(rel)
		if _, ok := keep[rel]; ok {
			return nil
		}
		if info, err := d.Info(); err == nil {
			bytes += info.Size()
		}
		if err := os.Remove(path); err != nil {
			slogx.Warn("purge icon file", "path", rel, "err", err)
			return nil
		}
		removed++
		return nil
	})
	if err != nil && !os.IsNotExist(err) {
		return removed, bytes, err
	}
	s.removeEmptyIconDirs(base)
	return removed, bytes, nil
}

// removeEmptyIconDirs 删除图标目录下的空子目录，保留根目录。
func (s *Service) removeEmptyIconDirs(base string) {
	var dirs []string
	if err := filepath.WalkDir(base, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			if os.IsNotExist(err) {
				return nil
			}
			slogx.Warn("扫描图标目录失败", "path", path, "err", err)
			return nil
		}
		if d.IsDir() && path != base {
			dirs = append(dirs, path)
		}
		return nil
	}); err != nil && !os.IsNotExist(err) {
		slogx.Warn("扫描图标目录失败", "path", base, "err", err)
	}
	for i := len(dirs) - 1; i >= 0; i-- {
		entries, err := os.ReadDir(dirs[i])
		if err != nil {
			slogx.Warn("读取图标目录失败", "path", dirs[i], "err", err)
			continue
		}
		if len(entries) > 0 {
			continue
		}
		if err := os.Remove(dirs[i]); err != nil && !os.IsNotExist(err) {
			slogx.Warn("删除空图标目录失败", "path", dirs[i], "err", err)
		}
	}
}

func strPtr(s string) *string { return &s }
