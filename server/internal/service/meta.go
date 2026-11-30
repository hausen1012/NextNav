package service

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"nextnav/internal/slogx"
)

type MetaResult struct {
	ResolvedURL string  `json:"resolvedUrl"`
	Host        string  `json:"host"`
	Title       string  `json:"title"`
	Description string  `json:"description"`
	IconURL     *string `json:"iconUrl,omitempty"`
	IconPath    *string `json:"iconPath,omitempty"`
}

var (
	titleRegex       = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`)
	descRegex1       = regexp.MustCompile(`(?is)<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']*)["']`)
	descRegex2       = regexp.MustCompile(`(?is)<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:description|og:description)["']`)
	iconLinkTagRegex = regexp.MustCompile(`(?is)<link\b[^>]*>`)
	linkRelRegex     = regexp.MustCompile(`(?is)\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))`)
	linkHrefRegex    = regexp.MustCompile(`(?is)\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))`)
	linkSizesRegex   = regexp.MustCompile(`(?is)\bsizes\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))`)
	iconSizeRegex    = regexp.MustCompile(`(?i)(\d+)\s*x\s*(\d+)`)
)

type iconCandidate struct {
	href  string
	score int
}

// extractIconHrefs 返回页面声明的全部图标地址，按可用性排序并去重。
func extractIconHrefs(body string, limit int) []string {
	if limit <= 0 {
		return nil
	}
	seen := make(map[string]struct{})
	candidates := make([]iconCandidate, 0, limit)
	for _, tag := range iconLinkTagRegex.FindAllString(body, -1) {
		rel := linkAttribute(linkRelRegex, tag)
		if !strings.Contains(strings.ToLower(rel), "icon") {
			continue
		}
		href := linkAttribute(linkHrefRegex, tag)
		if href == "" {
			continue
		}
		if _, ok := seen[href]; ok {
			continue
		}
		seen[href] = struct{}{}
		candidates = append(candidates, iconCandidate{
			href:  href,
			score: iconCandidateScore(rel, linkAttribute(linkSizesRegex, tag), href),
		})
	}
	sort.SliceStable(candidates, func(i, j int) bool {
		return candidates[i].score > candidates[j].score
	})
	if len(candidates) > limit {
		candidates = candidates[:limit]
	}
	hrefs := make([]string, 0, len(candidates))
	for _, c := range candidates {
		hrefs = append(hrefs, c.href)
	}
	return hrefs
}

func linkAttribute(re *regexp.Regexp, tag string) string {
	match := re.FindStringSubmatch(tag)
	for i := 1; i < len(match); i++ {
		if v := strings.TrimSpace(match[i]); v != "" {
			return v
		}
	}
	return ""
}

func iconCandidateScore(rel, sizes, href string) int {
	score := 50
	switch lower := strings.ToLower(rel); {
	case strings.Contains(lower, "apple-touch-icon"):
		score = 80
	case strings.Contains(lower, "shortcut"):
		score = 30
	}
	if strings.Contains(strings.ToLower(href), ".svg") {
		score += 20
	}
	sizes = strings.ToLower(sizes)
	if strings.Contains(sizes, "any") {
		score += 15
	} else if match := iconSizeRegex.FindStringSubmatch(sizes); len(match) == 3 {
		size, _ := strconv.Atoi(match[1])
		switch {
		case size >= 192:
			score += 18
		case size >= 64:
			score += 12
		case size >= 32:
			score += 6
		}
	}
	return score
}

func (s *Service) FetchMeta(rawURL string) (*MetaResult, error) {
	start := time.Now()
	rawURL = strings.TrimSpace(rawURL)
	if !strings.HasPrefix(rawURL, "http://") && !strings.HasPrefix(rawURL, "https://") {
		rawURL = "https://" + rawURL
	}
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed.Host == "" {
		slogx.Warn("获取网站信息失败: 无效的URL", "url", rawURL)
		return nil, errors.New("invalid url")
	}

	res := &MetaResult{
		ResolvedURL: rawURL,
		Host:        hostOf(rawURL),
	}

	policy, client := s.fetchRuntime()
	slogx.Debug("获取网站信息请求",
		"url", rawURL,
		"proxy", proxyRedacted(policy.ProxyURL),
		"userAgent", policy.HTMLUserAgent,
		"accept", policy.HTMLAccept,
		"timeoutMs", policy.MetaTimeout.Milliseconds(),
		"htmlMaxBytes", policy.HTMLMaxBytes,
	)
	ctx, cancel := context.WithTimeout(context.Background(), policy.MetaTimeout)
	defer cancel()

	req, err := newFetchRequest(ctx, http.MethodGet, rawURL, policy.HTMLUserAgent, policy.HTMLAccept)
	if err != nil {
		slogx.Warn("获取网站信息失败: 创建请求失败", "url", rawURL, "err", err)
		return res, nil
	}

	resp, err := client.Do(req)
	if err != nil {
		slogx.Warn("获取网站信息失败: 请求连接异常", "url", rawURL, "err", err)
		return res, nil
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 400 {
		slogx.Warn("获取网站信息警告: 响应状态码异常", "url", rawURL, "status", resp.StatusCode)
	}

	if resp.Request != nil && resp.Request.URL != nil {
		res.ResolvedURL = resp.Request.URL.String()
		res.Host = hostOf(res.ResolvedURL)
	}

	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, policy.HTMLMaxBytes))
	bodyStr := string(bodyBytes)

	// 1. Extract Title
	if match := titleRegex.FindStringSubmatch(bodyStr); len(match) > 1 {
		res.Title = strings.TrimSpace(html.UnescapeString(match[1]))
	}

	// 2. Extract Description
	if match := descRegex1.FindStringSubmatch(bodyStr); len(match) > 1 {
		res.Description = strings.TrimSpace(html.UnescapeString(match[1]))
	} else if match := descRegex2.FindStringSubmatch(bodyStr); len(match) > 1 {
		res.Description = strings.TrimSpace(html.UnescapeString(match[1]))
	}

	// 3. Extract and fetch Favicon
	iconHref := extractIconHref(bodyStr)

	var iconAbsURL string
	if iconHref != "" {
		if u, err := url.Parse(iconHref); err == nil {
			if resp.Request != nil && resp.Request.URL != nil {
				iconAbsURL = resp.Request.URL.ResolveReference(u).String()
			}
		}
	}
	if iconAbsURL == "" && resp.Request != nil && resp.Request.URL != nil {
		iconAbsURL = resp.Request.URL.Scheme + "://" + resp.Request.URL.Host + "/favicon.ico"
	}

	if iconAbsURL != "" {
		iconPath, err := s.fetchAndSaveFavicon(ctx, iconAbsURL)
		if err != nil {
			slogx.Warn("获取网站信息警告: 获取网页图标失败", "url", rawURL, "iconUrl", iconAbsURL, "err", err)
		} else if iconPath != "" {
			res.IconPath = &iconPath
			u := "/" + iconPath
			res.IconURL = &u
		}
	}

	slogx.Debug("获取网站信息成功",
		"url", rawURL,
		"resolvedUrl", res.ResolvedURL,
		"title", res.Title,
		"hasDescription", res.Description != "",
		"iconSaved", res.IconPath != nil,
		"ms", time.Since(start).Milliseconds(),
	)
	return res, nil
}

func (s *Service) fetchAndSaveFavicon(ctx context.Context, favURL string) (string, error) {
	policy, client := s.fetchRuntime()
	data, err := s.fetchIconData(ctx, client, policy, favURL)
	if err != nil {
		return "", err
	}
	return s.SaveIconContent(data, favURL)
}

func (s *Service) fetchIconData(ctx context.Context, client *http.Client, policy FetchPolicy, favURL string) ([]byte, error) {
	if strings.HasPrefix(strings.ToLower(favURL), "data:") {
		return decodeDataIcon(favURL, policy.IconMaxBytes)
	}
	req, err := newFetchRequest(ctx, http.MethodGet, favURL, policy.IconUserAgent, policy.IconAccept)
	if err != nil {
		return nil, err
	}

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("icon status %d", resp.StatusCode)
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, policy.IconMaxBytes))
	if err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, errors.New("empty icon data")
	}
	slogx.Debug("下载网站图标成功", "url", favURL, "bytes", len(data))
	return data, nil
}

// decodeDataIcon 解码 data:image/... 形式的内联图标。
func decodeDataIcon(raw string, maxBytes int64) ([]byte, error) {
	comma := strings.IndexByte(raw, ',')
	if comma < 0 {
		return nil, errors.New("invalid data url")
	}
	meta := strings.ToLower(raw[5:comma])
	if !strings.HasPrefix(meta, "image/") {
		return nil, errors.New("invalid data url")
	}
	payload := raw[comma+1:]
	var data []byte
	var err error
	if strings.HasSuffix(meta, ";base64") {
		data, err = base64.StdEncoding.DecodeString(payload)
	} else {
		var decoded string
		decoded, err = url.PathUnescape(payload)
		data = []byte(decoded)
	}
	if err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, errors.New("empty icon data")
	}
	if int64(len(data)) > maxBytes {
		return nil, ErrImageTooLarge
	}
	return data, nil
}
