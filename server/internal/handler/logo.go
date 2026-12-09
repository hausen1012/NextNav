package handler

import (
	"errors"
	"io"
	"net/http"

	"nextnav/internal/httpx"
	"nextnav/internal/service"
	"nextnav/internal/slogx"
)

func (a *API) UploadLogo(w http.ResponseWriter, r *http.Request) {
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
	if int64(len(data)) > limit {
		httpx.Fail(w, http.StatusBadRequest, "file_too_large", uploadLimitMessage(limit))
		return
	}

	logoURL, err := a.Service.SaveLogo(data, header.Filename)
	if errors.Is(err, service.ErrInvalidImageType) {
		httpx.Fail(w, http.StatusBadRequest, "invalid_type", "仅支持 PNG、JPEG、WebP、ICO、SVG、GIF、BMP 或 AVIF 格式的图片")
		return
	}
	if err != nil {
		slogx.Error("上传站点Logo失败", "filename", header.Filename, "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "保存 Logo 失败")
		return
	}

	slogx.Debug("上传站点Logo成功", "filename", header.Filename, "logoUrl", logoURL)
	httpx.JSON(w, http.StatusOK, map[string]string{"logoUrl": logoURL})
}

func (a *API) RemoveLogo(w http.ResponseWriter, r *http.Request) {
	if err := a.Service.RemoveLogo(); err != nil {
		slogx.Error("清除站点Logo失败", "err", err)
		httpx.Fail(w, http.StatusInternalServerError, "internal", "清除 Logo 失败")
		return
	}
	slogx.Debug("清除站点Logo成功")
	w.WriteHeader(http.StatusNoContent)
}
