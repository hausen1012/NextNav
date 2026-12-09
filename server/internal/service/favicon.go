package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"nextnav/internal/slogx"
)

var (
	ErrInvalidDomain   = errors.New("invalid domain")
	ErrFaviconNotFound = errors.New("favicon not found")
)

const maxFaviconCandidates = 6

// FaviconRetryDelay 是抓取失败后不再回源的冷却时长，避免每次刷新都重跑完整抓取链路。
const FaviconRetryDelay = 10 * time.Minute

var faviconCacheExts = []string{".ico", ".png", ".jpg", ".webp", ".svg", ".gif", ".bmp", ".avif"}

// faviconFetch 记录在途抓取或失败冷却；成功结果以磁盘缓存为准，不在此记录。
type faviconFetch struct {
	done       chan struct{}
	stateMu    sync.Mutex
	finished   bool
	failedTime time.Time
}

// CleanDomain normalizes a domain string, stripping protocols and paths.
func CleanDomain(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", ErrInvalidDomain
	}
	if strings.HasPrefix(s, "http://") || strings.HasPrefix(s, "https://") {
		u, err := url.Parse(s)
		if err != nil || u.Host == "" {
			return "", ErrInvalidDomain
		}
		s = u.Host
	} else if idx := strings.Index(s, "/"); idx != -1 {
		s = s[:idx]
	}
	s = strings.ToLower(strings.TrimSpace(s))
	if s == "" || strings.ContainsAny(s, " \t\r\n\\?#@") {
		return "", ErrInvalidDomain
	}
	return s, nil
}

// ExtractDomain extracts and cleans the host (port preserved) from a raw link URL.
func ExtractDomain(rawURL string) string {
	rawURL = strings.TrimSpace(rawURL)
	if rawURL == "" {
		return ""
	}
	if !strings.HasPrefix(rawURL, "http://") && !strings.HasPrefix(rawURL, "https://") {
		rawURL = "https://" + rawURL
	}
	u, err := url.Parse(rawURL)
	if err != nil {
		return ""
	}
	dom, err := CleanDomain(stripDefaultPort(u.Scheme, u.Host))
	if err != nil {
		return ""
	}
	return dom
}

// stripDefaultPort 去掉与协议对应的默认端口，避免同一主机分裂成两份缓存键。
func stripDefaultPort(scheme, host string) string {
	switch strings.ToLower(scheme) {
	case "http":
		return strings.TrimSuffix(host, ":80")
	case "https":
		return strings.TrimSuffix(host, ":443")
	}
	return host
}

// hostWithoutPort 去掉 host 的端口，供不接受端口的公共图标服务使用。
func hostWithoutPort(host string) string {
	h, _, err := net.SplitHostPort(host)
	if err != nil {
		return host
	}
	if strings.Contains(h, ":") {
		return "[" + h + "]"
	}
	return h
}

// faviconDomainForTemplate 按模板类型选择域名：本站图标代理保留端口，公共图标服务只用主机名。
func faviconDomainForTemplate(template, host string) string {
	if strings.Contains(template, "/api/favicon/") {
		return host
	}
	return hostWithoutPort(host)
}

// FormatFaviconURL formats a favicon service URL using the template and domain.
// Supports "{domain}" placeholder, or appends domain to prefix.
func FormatFaviconURL(template, domain string) string {
	template = strings.TrimSpace(template)
	domain = strings.TrimSpace(domain)
	if template == "" || domain == "" {
		return ""
	}
	if strings.Contains(template, "{domain}") {
		return strings.ReplaceAll(template, "{domain}", domain)
	}
	if strings.HasSuffix(template, "/") {
		return template + domain
	}
	return template + "/" + domain
}

// GetOrFetchFavicon retrieves a cached favicon or fetches it from the remote site.
// 同一域名的并发请求共享一次抓取；失败结果在冷却期内直接返回，不再回源。
func (s *Service) GetOrFetchFavicon(ctx context.Context, domain string) (string, error) {
	dom, err := CleanDomain(domain)
	if err != nil {
		slogx.Warn("获取网站图标失败: 无效的域名", "domain", domain, "err", err)
		return "", err
	}

	// 1. Check filesystem cache
	if iconPath, ok := s.findCachedFavicon(dom); ok {
		slogx.Debug("命中网站图标缓存", "domain", dom, "path", iconPath)
		return iconPath, nil
	}

	// 2. Share one in-flight fetch per domain
	flight, leader := s.beginFaviconFetch(dom)
	if !leader {
		if failedAt, cooling := flight.failed(); cooling {
			slogx.Debug("网站图标处于失败冷却期", "domain", dom, "failedAt", failedAt)
			return "", ErrFaviconNotFound
		}
		select {
		case <-flight.done:
		case <-ctx.Done():
			return "", ctx.Err()
		}
		// 磁盘缓存由发起方写入，后续请求直接命中。
		if iconPath, ok := s.findCachedFavicon(dom); ok {
			return iconPath, nil
		}
		return "", ErrFaviconNotFound
	}
	defer s.endFaviconFetch(dom, flight)

	// 3. Fetch from remote and persist under the domain key
	iconPath, fetchErr := s.fetchFaviconForDomain(ctx, dom)
	if fetchErr != nil {
		flight.markFailed()
		slogx.Warn("获取网站图标失败: 未能从远端获取图标", "domain", dom, "err", fetchErr)
		return "", fetchErr
	}
	return iconPath, nil
}

// beginFaviconFetch 返回域名对应的在途抓取；leader 为 true 时由调用方执行抓取。
// 已结束且冷却期已过的记录视为过期，直接替换为新的抓取。
func (s *Service) beginFaviconFetch(dom string) (*faviconFetch, bool) {
	s.faviconMu.Lock()
	defer s.faviconMu.Unlock()
	if flight, ok := s.faviconFetch[dom]; ok {
		if !flight.stale() {
			return flight, false
		}
		delete(s.faviconFetch, dom)
	}
	flight := &faviconFetch{done: make(chan struct{})}
	s.faviconFetch[dom] = flight
	return flight, true
}

// endFaviconFetch 结束在途标记；抓取失败时保留记录以承载冷却窗口，成功后立即移除。
func (s *Service) endFaviconFetch(dom string, flight *faviconFetch) {
	flight.finish()
	close(flight.done)

	s.faviconMu.Lock()
	defer s.faviconMu.Unlock()
	if current, ok := s.faviconFetch[dom]; ok && current == flight && flight.stale() {
		delete(s.faviconFetch, dom)
	}
}

func (f *faviconFetch) finish() {
	f.stateMu.Lock()
	f.finished = true
	f.stateMu.Unlock()
}

func (f *faviconFetch) markFailed() {
	f.stateMu.Lock()
	f.failedTime = time.Now()
	f.stateMu.Unlock()
}

// failed 在冷却窗口内返回最近一次失败时间。
func (f *faviconFetch) failed() (time.Time, bool) {
	f.stateMu.Lock()
	defer f.stateMu.Unlock()
	return f.failedTime, !f.failedTime.IsZero() && time.Since(f.failedTime) < FaviconRetryDelay
}

// stale 判断已结束的记录是否可移除：成功（无失败时间）或冷却期已过。
// 仍在途的记录恒为 false，保证并发请求共享同一次抓取。
func (f *faviconFetch) stale() bool {
	f.stateMu.Lock()
	defer f.stateMu.Unlock()
	if !f.finished {
		return false
	}
	return f.failedTime.IsZero() || time.Since(f.failedTime) >= FaviconRetryDelay
}

func (s *Service) fetchFaviconForDomain(ctx context.Context, dom string) (string, error) {
	policy, client := s.fetchRuntime()
	slogx.Debug("获取网站图标请求",
		"domain", dom,
		"proxy", proxyRedacted(policy.ProxyURL),
		"htmlUserAgent", policy.HTMLUserAgent,
		"iconUserAgent", policy.IconUserAgent,
		"timeoutMs", policy.FaviconTimeout.Milliseconds(),
		"iconMaxBytes", policy.IconMaxBytes,
		"fallbacks", len(policy.FaviconFallbacks),
	)
	ctx, cancel := context.WithTimeout(ctx, policy.FaviconTimeout)
	defer cancel()

	// 直连站点：首页声明的全部图标，再试默认路径。
	for _, scheme := range []string{"https://", "http://"} {
		base := scheme + dom
		for _, iconURL := range s.extractIconURLs(ctx, client, policy, base) {
			if path, ok := s.fetchAndCacheFavicon(ctx, client, policy, dom, iconURL); ok {
				return path, nil
			}
		}
		if path, ok := s.fetchAndCacheFavicon(ctx, client, policy, dom, base+"/favicon.ico"); ok {
			return path, nil
		}
	}

	// 公共图标服务兜底：只接受主机名，不认端口；并发请求，首个成功结果落盘。
	fallbackDomain := hostWithoutPort(dom)
	fallbackURLs := make([]string, 0, len(policy.FaviconFallbacks))
	for _, template := range policy.FaviconFallbacks {
		if favURL := FormatFaviconURL(template, fallbackDomain); favURL != "" {
			fallbackURLs = append(fallbackURLs, favURL)
		}
	}
	if path, ok := s.fetchFirstFallbackFavicon(ctx, client, policy, dom, fallbackURLs); ok {
		return path, nil
	}

	return "", ErrFaviconNotFound
}

// fetchFirstFallbackFavicon 并发请求全部兜底图标服务，采用首个成功结果并取消其余请求。
func (s *Service) fetchFirstFallbackFavicon(ctx context.Context, client *http.Client, policy FetchPolicy, dom string, urls []string) (string, bool) {
	if len(urls) == 0 {
		return "", false
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	type fetched struct {
		url  string
		data []byte
	}
	results := make(chan fetched, len(urls))
	var wg sync.WaitGroup
	wg.Add(len(urls))
	for _, favURL := range urls {
		go func(u string) {
			defer wg.Done()
			data, err := s.fetchIconData(ctx, client, policy, u)
			if err != nil || len(data) == 0 {
				slogx.Debug("获取网站图标候选失败", "domain", dom, "url", u, "bytes", len(data), "err", err)
				return
			}
			results <- fetched{url: u, data: data}
		}(favURL)
	}
	go func() {
		wg.Wait()
		close(results)
	}()

	for r := range results {
		path, err := s.saveFaviconCache(dom, r.data, r.url)
		if err != nil {
			slogx.Warn("保存网站图标缓存失败", "domain", dom, "url", r.url, "err", err)
			continue
		}
		slogx.Debug("获取并缓存网站图标成功", "domain", dom, "url", r.url, "path", path, "bytes", len(r.data))
		cancel()
		return path, true
	}
	return "", false
}

func (s *Service) fetchAndCacheFavicon(ctx context.Context, client *http.Client, policy FetchPolicy, dom, favURL string) (string, bool) {
	data, err := s.fetchIconData(ctx, client, policy, favURL)
	if err != nil || len(data) == 0 {
		slogx.Debug("获取网站图标候选失败", "domain", dom, "url", favURL, "bytes", len(data), "err", err)
		return "", false
	}
	path, err := s.saveFaviconCache(dom, data, favURL)
	if err != nil {
		slogx.Warn("保存网站图标缓存失败", "domain", dom, "url", favURL, "err", err)
		return "", false
	}
	slogx.Debug("获取并缓存网站图标成功", "domain", dom, "url", favURL, "path", path, "bytes", len(data))
	return path, true
}

// findCachedFavicon 返回域名对应的缓存图标路径，文件不存在时返回 false。
func (s *Service) findCachedFavicon(domain string) (string, bool) {
	dom, err := CleanDomain(domain)
	if err != nil {
		return "", false
	}
	relBase, absBase := s.faviconCacheBase(dom)
	for _, ext := range faviconCacheExts {
		info, statErr := os.Stat(absBase + ext)
		if statErr == nil && !info.IsDir() {
			return relBase + ext, true
		}
	}
	return "", false
}

// faviconCacheBase 返回域名缓存的相对路径前缀与绝对路径前缀。
func (s *Service) faviconCacheBase(dom string) (string, string) {
	sum := sha256.Sum256([]byte(dom))
	hash := hex.EncodeToString(sum[:])
	relBase := filepath.ToSlash(filepath.Join("icons", "favicon", hash[:2], hash[2:4], hash))
	return relBase, filepath.Join(s.DataDir(), filepath.FromSlash(relBase))
}

// saveFaviconCache 按域名哈希落盘图标内容并返回相对路径。
func (s *Service) saveFaviconCache(domain string, data []byte, filename string) (string, error) {
	dom, err := CleanDomain(domain)
	if err != nil {
		return "", err
	}
	ext, err := s.validateIconContent(data, filename)
	if err != nil {
		return "", err
	}

	relBase, absBase := s.faviconCacheBase(dom)
	fullPath := absBase + ext
	if err := writeFileAtomic(fullPath, data); err != nil {
		slogx.Error("写入网站图标缓存失败", "domain", dom, "path", fullPath, "err", err)
		return "", err
	}

	// 刷新后的图标类型可能变化，清理旧扩展名，避免查到上一次的文件。
	for _, oldExt := range faviconCacheExts {
		if oldExt == ext {
			continue
		}
		if removeErr := os.Remove(absBase + oldExt); removeErr != nil && !os.IsNotExist(removeErr) {
			slogx.Warn("清理旧网站图标缓存失败", "domain", dom, "path", absBase+oldExt, "err", removeErr)
		}
	}
	return relBase + ext, nil
}

// extractIconURLs 抓取首页并按优先级返回全部图标绝对地址。
func (s *Service) extractIconURLs(ctx context.Context, client *http.Client, policy FetchPolicy, targetURL string) []string {
	req, err := newFetchRequest(ctx, http.MethodGet, targetURL, policy.HTMLUserAgent, policy.HTMLAccept)
	if err != nil {
		return nil
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, policy.HTMLMaxBytes))
	if err != nil {
		return nil
	}
	base := resp.Request.URL
	urls := make([]string, 0, maxFaviconCandidates)
	for _, href := range extractIconHrefs(string(body), maxFaviconCandidates) {
		if strings.HasPrefix(strings.ToLower(href), "data:") {
			urls = append(urls, href)
			continue
		}
		u, err := url.Parse(href)
		if err != nil || (u.Scheme != "" && u.Scheme != "http" && u.Scheme != "https") {
			continue
		}
		if base != nil {
			u = base.ResolveReference(u)
		}
		if u.Scheme != "http" && u.Scheme != "https" {
			continue
		}
		urls = append(urls, u.String())
	}
	return urls
}
