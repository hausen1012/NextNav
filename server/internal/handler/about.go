package handler

import (
	"net/http"
	"strings"

	"nextnav/internal/buildinfo"
	"nextnav/internal/httpx"
)

// About 返回当前版本与缓存的更新检查结果，供管理端「关于项目」页展示。
func (a *API) About(w http.ResponseWriter, r *http.Request) {
	repoURL, docsURL := aboutLinks()
	httpx.JSON(w, http.StatusOK, map[string]any{
		"version": buildinfo.Version,
		"repoUrl": repoURL,
		"docsUrl": docsURL,
		"update":  a.Service.GetUpdateStatus(),
	})
}

func aboutLinks() (string, string) {
	parts := strings.SplitN(buildinfo.Repo, "/", 2)
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return "", ""
	}
	return "https://github.com/" + buildinfo.Repo,
		"https://" + parts[0] + ".github.io/" + parts[1] + "/"
}

// CheckUpdate 立即检查最新发布版本并返回结果。
func (a *API) CheckUpdate(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, http.StatusOK, map[string]any{
		"update": a.Service.CheckUpdate(r.Context()),
	})
}
