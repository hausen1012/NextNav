package handler

import (
	"net/http"

	"nextnav/internal/buildinfo"
	"nextnav/internal/httpx"
)

// About 返回当前版本与缓存的更新检查结果，供管理端「关于项目」页展示。
func (a *API) About(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, http.StatusOK, map[string]any{
		"version": buildinfo.Version,
		"update":  a.Service.GetUpdateStatus(),
	})
}

// CheckUpdate 立即检查最新发布版本并返回结果。
func (a *API) CheckUpdate(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, http.StatusOK, map[string]any{
		"update": a.Service.CheckUpdate(r.Context()),
	})
}
