package handler

import (
	"html"
	"io/fs"
	"net/http"
	"path"
	"strings"

	"nextnav/internal/service"
)

// NewAPI constructs the handler set. spaFS is the embedded frontend build.
func NewAPI(svc *service.Service, spaFS fs.FS) *API {
	return &API{
		Service:    svc,
		spaHandler: newSPAHandler(spaFS, svc),
	}
}

// newSPAHandler serves static assets from the embedded FS and falls back to
// index.html for client-side routes. Missing assets return 404: answering a
// script or stylesheet request with the SPA shell would be cached as a valid
// 200 and leave the page permanently blank.
func newSPAHandler(spaFS fs.FS, svc *service.Service) http.Handler {
	fileServer := http.FileServer(http.FS(spaFS))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		clean := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if clean == "" || clean == "." || clean == "index.html" {
			writeIndex(w, spaFS, svc)
			return
		}
		if f, err := spaFS.Open(clean); err == nil {
			_ = f.Close()
			if clean == "sw.js" || clean == "registerSW.js" || clean == "manifest.webmanifest" {
				w.Header().Set("Cache-Control", "no-cache")
			}
			fileServer.ServeHTTP(w, r)
			return
		}
		if isAssetPath(clean) {
			writeAssetNotFound(w, r)
			return
		}
		// Unknown path: hand it to the SPA router.
		writeIndex(w, spaFS, svc)
	})
}

// isAssetPath 判断请求是否指向静态资源文件而非前端路由；
// 以扩展名区分，缺失的资源必须返回 404 而不是入口 HTML。
func isAssetPath(name string) bool {
	return strings.Contains(path.Base(name), ".")
}

// writeAssetNotFound 返回不可缓存的 404，避免新部署的真实资源被旧失败结果掩盖。
func writeAssetNotFound(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	http.NotFound(w, r)
}

// writeIndex 输出入口 HTML，并按站点设置注入默认主题与站点图标。
func writeIndex(w http.ResponseWriter, spaFS fs.FS, svc *service.Service) {
	data, err := fs.ReadFile(spaFS, "index.html")
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	if err != nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte("<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"UTF-8\"/><title>NextNav</title></head><body><p style=\"font-family:sans-serif;padding:2rem;text-align:center;color:#666;\">前端资源未构建，请运行 npm run build 后重启服务。</p></body></html>"))
		return
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(injectSiteMeta(data, svc.GetPublicSite()))
}

// injectSiteMeta 在入口 HTML 中写入站点标题、描述、默认主题与自定义图标，占位不存在时保持原样。
func injectSiteMeta(index []byte, site service.PublicSiteDTO) []byte {
	page := string(index)
	title := site.Name
	if site.Subtitle != "" {
		title += " - " + site.Subtitle
	}
	page = strings.Replace(page, `<title>NextNav</title>`, `<title>`+html.EscapeString(title)+`</title>`, 1)
	page = strings.Replace(page,
		`<meta name="description" content="" />`,
		`<meta name="description" content="`+html.EscapeString(site.Description)+`" />`, 1)
	page = strings.Replace(page,
		`data-theme="light"`,
		`data-theme="light" data-default-theme="`+html.EscapeString(site.DefaultTheme)+`"`, 1)

	if site.LogoURL != nil && *site.LogoURL != "" {
		logo := html.EscapeString(*site.LogoURL)
		page = strings.Replace(page,
			`<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`,
			`<link rel="icon" href="`+logo+`" />`, 1)
		page = strings.Replace(page,
			`<link rel="apple-touch-icon" href="/apple-touch-icon.png" />`,
			`<link rel="apple-touch-icon" href="`+logo+`" />`, 1)
	}
	return []byte(page)
}
