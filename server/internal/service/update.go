package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"nextnav/internal/buildinfo"
	"nextnav/internal/slogx"
)

const (
	// updateRepo 是发布版本的 GitHub 仓库。
	updateRepo = "hausen1012/NextNav"
	// updateCheckInterval 是后台自动检查的间隔。
	updateCheckInterval = 24 * time.Hour
	// updateStartupDelay 推迟首次后台检查，避免与启动初始化争抢资源。
	updateStartupDelay = 10 * time.Second
	// updateDedupWindow 内的重复检查直接复用上次结果。
	updateDedupWindow = 30 * time.Second
	// updateRequestTimeout 是单次查询发布信息的超时上限。
	updateRequestTimeout = 10 * time.Second
	// updateMaxBodyBytes 限制发布信息响应体读取量。
	updateMaxBodyBytes = 256 * 1024
)

// updateReleaseAPI 是查询最新发布版本的地址，测试中可替换。
var updateReleaseAPI = "https://api.github.com/repos/" + updateRepo + "/releases/latest"

// UpdateStatus 是当前实例与最新发布版本的比对结果。
type UpdateStatus struct {
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion"`
	HasUpdate      bool   `json:"hasUpdate"`
	Comparable     bool   `json:"comparable"`
	ReleaseURL     string `json:"releaseUrl"`
	CheckedAt      int64  `json:"checkedAt"`
	Error          string `json:"error"`
}

type updateState struct {
	mu     sync.Mutex
	status UpdateStatus
	last   time.Time
	// done 非 nil 表示检查请求进行中，并发的调用方等待其完成后复用结果。
	done chan struct{}
}

// GetUpdateStatus 返回缓存的检查结果，不触发网络请求。
func (s *Service) GetUpdateStatus() UpdateStatus {
	s.update.mu.Lock()
	defer s.update.mu.Unlock()
	return s.updateStatusLocked()
}

func (s *Service) updateStatusLocked() UpdateStatus {
	st := s.update.status
	st.CurrentVersion = buildinfo.Version
	_, st.Comparable = versionSegments(buildinfo.Version)
	return st
}

// CheckUpdate 查询最新发布版本；失败时保留上次结果并记录原因。
// 网络请求在锁外执行，读取方不会被阻塞；并发调用会等待同一次检查。
func (s *Service) CheckUpdate(ctx context.Context) UpdateStatus {
	s.update.mu.Lock()
	if waiting := s.update.done; waiting != nil {
		s.update.mu.Unlock()
		<-waiting
		return s.GetUpdateStatus()
	}
	if !s.update.last.IsZero() && time.Since(s.update.last) < updateDedupWindow {
		st := s.updateStatusLocked()
		s.update.mu.Unlock()
		return st
	}
	done := make(chan struct{})
	s.update.done = done
	s.update.last = time.Now()
	s.update.mu.Unlock()

	tag, releaseURL, err := s.fetchLatestRelease(ctx)

	s.update.mu.Lock()
	st := s.update.status
	st.CheckedAt = time.Now().UnixMilli()
	if err != nil {
		st.Error = err.Error()
		slogx.Warn("检查更新失败", "err", err)
	} else {
		st.LatestVersion = tag
		st.ReleaseURL = releaseURL
		st.Error = ""
		st.HasUpdate = isNewerVersion(tag, buildinfo.Version)
		slogx.Info("检查更新完成", "current", buildinfo.Version, "latest", tag, "hasUpdate", st.HasUpdate)
	}
	s.update.status = st
	s.update.done = nil
	s.update.mu.Unlock()
	close(done)

	return s.GetUpdateStatus()
}

// StartUpdateChecker 启动每天一次的发布版本检查。
func (s *Service) StartUpdateChecker(ctx context.Context) {
	go func() {
		timer := time.NewTimer(updateStartupDelay)
		defer timer.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-timer.C:
				s.CheckUpdate(ctx)
				timer.Reset(updateCheckInterval)
			}
		}
	}()
}

type githubRelease struct {
	TagName string `json:"tag_name"`
	HTMLURL string `json:"html_url"`
}

func (s *Service) fetchLatestRelease(ctx context.Context) (string, string, error) {
	_, client := s.fetchRuntime()
	ctx, cancel := context.WithTimeout(ctx, updateRequestTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, updateReleaseAPI, nil)
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "NextNav/"+buildinfo.Version)

	resp, err := client.Do(req)
	if err != nil {
		return "", "", errors.New("无法连接 GitHub，请检查网络后重试")
	}
	defer resp.Body.Close()

	switch resp.StatusCode {
	case http.StatusOK:
	case http.StatusNotFound:
		return "", "", errors.New("仓库尚未发布任何版本")
	default:
		return "", "", fmt.Errorf("GitHub 返回状态码 %d", resp.StatusCode)
	}

	var rel githubRelease
	if err := json.NewDecoder(io.LimitReader(resp.Body, updateMaxBodyBytes)).Decode(&rel); err != nil {
		return "", "", errors.New("无法解析发布信息")
	}
	if rel.TagName == "" {
		return "", "", errors.New("发布信息缺少版本号")
	}
	return rel.TagName, rel.HTMLURL, nil
}

// isNewerVersion 判断 latest 是否高于 current；任一侧无法解析时视为无更新。
func isNewerVersion(latest, current string) bool {
	cmp, ok := compareVersions(current, latest)
	return ok && cmp < 0
}

// compareVersions 比较版本号核心数字段，返回 -1/0/1；无法解析时 ok 为 false。
// 忽略 v 前缀、预发布标识与构建元数据，仅按主次修订号比较。
func compareVersions(a, b string) (int, bool) {
	segsA, okA := versionSegments(a)
	segsB, okB := versionSegments(b)
	if !okA || !okB {
		return 0, false
	}

	total := len(segsA)
	if len(segsB) > total {
		total = len(segsB)
	}
	for i := 0; i < total; i++ {
		var x, y int
		if i < len(segsA) {
			x = segsA[i]
		}
		if i < len(segsB) {
			y = segsB[i]
		}
		if x != y {
			if x < y {
				return -1, true
			}
			return 1, true
		}
	}
	return 0, true
}

// versionSegments 提取形如 1.2.3 的数字段；dev、提交哈希等非版本号返回 false。
func versionSegments(v string) ([]int, bool) {
	v = strings.TrimSpace(v)
	v = strings.TrimPrefix(strings.TrimPrefix(v, "v"), "V")
	if i := strings.IndexAny(v, "-+"); i >= 0 {
		v = v[:i]
	}
	if v == "" {
		return nil, false
	}

	parts := strings.Split(v, ".")
	segs := make([]int, 0, len(parts))
	for _, p := range parts {
		n, err := strconv.Atoi(p)
		if err != nil || n < 0 {
			return nil, false
		}
		segs = append(segs, n)
	}
	return segs, true
}
