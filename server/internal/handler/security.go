package handler

import "net/http"

// SecurityHeaders 为所有响应补充浏览器安全限制。
// 仅限制被嵌入与内容嗅探，不下发 script-src 等策略：站点允许管理端注入自定义 HTML/CSS。
func (a *API) SecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Frame-Options", "DENY")
		h.Set("Content-Security-Policy", "frame-ancestors 'none'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}
