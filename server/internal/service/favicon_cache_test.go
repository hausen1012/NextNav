package service

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"nextnav/internal/store"
)

var cacheTestPNG = []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}
var cacheTestICO = []byte{0x00, 0x00, 0x01, 0x00}

func newCacheTestService(t *testing.T) (*Service, *store.Store) {
	t.Helper()
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	return New(st), st
}

func cacheFilePath(st *store.Store, rel string) string {
	return filepath.Join(st.DataDir, filepath.FromSlash(rel))
}

func TestFaviconCacheUsesDomainHash(t *testing.T) {
	svc, st := newCacheTestService(t)
	dom, err := CleanDomain("https://Example.com:8443/path")
	if err != nil {
		t.Fatalf("clean domain: %v", err)
	}
	if dom != "example.com:8443" {
		t.Fatalf("unexpected cleaned domain: %q", dom)
	}

	rel, err := svc.saveFaviconCache(dom, cacheTestPNG, "icon.png")
	if err != nil {
		t.Fatalf("save favicon cache: %v", err)
	}

	sum := sha256.Sum256([]byte(dom))
	hash := hex.EncodeToString(sum[:])
	want := filepath.ToSlash(filepath.Join("icons", "favicon", hash[:2], hash[2:4], hash+".png"))
	if rel != want {
		t.Fatalf("cache path = %q, want %q", rel, want)
	}
	if strings.Contains(rel, "example") {
		t.Fatalf("cache path should not contain the raw domain: %q", rel)
	}

	got, ok := svc.findCachedFavicon(dom)
	if !ok || got != rel {
		t.Fatalf("findCachedFavicon = %q, %v; want %q, true", got, ok, rel)
	}
	data, err := os.ReadFile(cacheFilePath(st, rel))
	if err != nil {
		t.Fatalf("read cache file: %v", err)
	}
	if string(data) != string(cacheTestPNG) {
		t.Fatalf("cache file content mismatch")
	}
}

func TestFaviconCacheReplacesStaleExtension(t *testing.T) {
	svc, st := newCacheTestService(t)
	dom, err := CleanDomain("example.com")
	if err != nil {
		t.Fatalf("clean domain: %v", err)
	}

	pngRel, err := svc.saveFaviconCache(dom, cacheTestPNG, "icon.png")
	if err != nil {
		t.Fatalf("save png cache: %v", err)
	}
	icoRel, err := svc.saveFaviconCache(dom, cacheTestICO, "icon.ico")
	if err != nil {
		t.Fatalf("save ico cache: %v", err)
	}
	if pngRel == icoRel {
		t.Fatalf("expected different cache paths for different icon types")
	}
	if _, err := os.Stat(cacheFilePath(st, pngRel)); !os.IsNotExist(err) {
		t.Fatalf("stale png cache should be removed, stat err = %v", err)
	}

	got, ok := svc.findCachedFavicon(dom)
	if !ok || got != icoRel {
		t.Fatalf("findCachedFavicon = %q, %v; want %q, true", got, ok, icoRel)
	}
}

func TestGetOrFetchFaviconHitsFilesystemCache(t *testing.T) {
	svc, _ := newCacheTestService(t)
	dom, err := CleanDomain("cache-test.invalid")
	if err != nil {
		t.Fatalf("clean domain: %v", err)
	}
	rel, err := svc.saveFaviconCache(dom, cacheTestPNG, "icon.png")
	if err != nil {
		t.Fatalf("save favicon cache: %v", err)
	}

	got, err := svc.GetOrFetchFavicon(context.Background(), "https://cache-test.invalid/")
	if err != nil {
		t.Fatalf("get cached favicon: %v", err)
	}
	if got != rel {
		t.Fatalf("GetOrFetchFavicon = %q, want %q", got, rel)
	}
}

func TestGetOrFetchFaviconFetchesAndCaches(t *testing.T) {
	var hits atomic.Int32
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if r.URL.Path == "/" {
			_, _ = w.Write([]byte(`<html><head><link rel="icon" href="/icon.png"></head></html>`))
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(cacheTestPNG)
	}))
	defer ts.Close()

	svc, st := newCacheTestService(t)
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	svc.fetchClient = newSafeHTTPClientWith(2*time.Second, fakeOutboundResolver{
		"cache.test": {net.ParseIP("8.8.8.8")},
	}, dial)

	rel, err := svc.GetOrFetchFavicon(context.Background(), "cache.test")
	if err != nil {
		t.Fatalf("fetch favicon: %v", err)
	}
	if !strings.HasPrefix(rel, "icons/favicon/") {
		t.Fatalf("unexpected cache path: %q", rel)
	}
	if _, err := os.Stat(cacheFilePath(st, rel)); err != nil {
		t.Fatalf("cache file missing: %v", err)
	}

	before := hits.Load()
	if _, err := svc.GetOrFetchFavicon(context.Background(), "cache.test"); err != nil {
		t.Fatalf("second favicon request: %v", err)
	}
	if hits.Load() != before {
		t.Fatalf("cache hit should not fetch remote again, hits %d -> %d", before, hits.Load())
	}
}

func TestGetOrFetchFaviconAcceptsRemoteSVG(t *testing.T) {
	const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8"/></svg>`
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/icon.svg" {
			w.Header().Set("Content-Type", "image/svg+xml")
			_, _ = w.Write([]byte(icon))
			return
		}
		_, _ = w.Write([]byte(`<html><head><link rel="icon" href="/icon.svg"></head></html>`))
	}))
	defer ts.Close()

	svc, st := newCacheTestService(t)
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	svc.fetchClient = newSafeHTTPClientWith(2*time.Second, fakeOutboundResolver{
		"svg.test": {net.ParseIP("8.8.8.8")},
	}, dial)

	rel, err := svc.GetOrFetchFavicon(context.Background(), "svg.test")
	if err != nil {
		t.Fatalf("fetch svg favicon: %v", err)
	}
	if !strings.HasSuffix(rel, ".svg") {
		t.Fatalf("expected .svg cache path, got %q", rel)
	}
	data, err := os.ReadFile(cacheFilePath(st, rel))
	if err != nil || string(data) != icon {
		t.Fatalf("svg cache content mismatch: %q, %v", data, err)
	}
}

func TestGetOrFetchFaviconDecodesInlineDataURI(t *testing.T) {
	encoded := base64.StdEncoding.EncodeToString(cacheTestPNG)
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`<html><head><link rel="icon" href="data:image/png;base64,` + encoded + `"></head></html>`))
	}))
	defer ts.Close()

	svc, _ := newCacheTestService(t)
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	svc.fetchClient = newSafeHTTPClientWith(2*time.Second, fakeOutboundResolver{
		"inline.test": {net.ParseIP("8.8.8.8")},
	}, dial)

	if _, err := svc.GetOrFetchFavicon(context.Background(), "inline.test"); err != nil {
		t.Fatalf("fetch inline favicon: %v", err)
	}
}

func TestGetOrFetchFaviconFallsBackToPublicService(t *testing.T) {
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/icon") {
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(cacheTestPNG)
			return
		}
		w.WriteHeader(http.StatusNotFound)
	}))
	defer ts.Close()

	svc, _ := newCacheTestService(t)
	policy, _ := svc.fetchRuntime()
	policy.FaviconFallbacks = []string{"http://fallback.test/icon?domain={domain}"}
	svc.fetchPolicy = policy

	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	svc.fetchClient = newSafeHTTPClientWith(2*time.Second, fakeOutboundResolver{
		"site.test":     {net.ParseIP("8.8.8.8")},
		"fallback.test": {net.ParseIP("9.9.9.9")},
	}, dial)

	rel, err := svc.GetOrFetchFavicon(context.Background(), "site.test")
	if err != nil {
		t.Fatalf("fallback favicon: %v", err)
	}
	if !strings.HasPrefix(rel, "icons/favicon/") {
		t.Fatalf("unexpected cache path: %q", rel)
	}
}

func TestGetOrFetchFaviconFallbacksConcurrently(t *testing.T) {
	slowCancelled := make(chan struct{})
	var once sync.Once
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.HasPrefix(r.URL.Path, "/slow"):
			// 慢服务保持挂起，等待首个成功结果取消它在途请求。
			<-r.Context().Done()
			once.Do(func() { close(slowCancelled) })
		case strings.HasPrefix(r.URL.Path, "/fast"):
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(cacheTestPNG)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer ts.Close()

	svc, _ := newCacheTestService(t)
	policy, _ := svc.fetchRuntime()
	policy.FaviconFallbacks = []string{
		"http://fallback.test/slow?domain={domain}",
		"http://fallback.test/fast?domain={domain}",
	}
	svc.fetchPolicy = policy

	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	svc.fetchClient = newSafeHTTPClientWith(2*time.Second, fakeOutboundResolver{
		"site.test":     {net.ParseIP("8.8.8.8")},
		"fallback.test": {net.ParseIP("9.9.9.9")},
	}, dial)

	start := time.Now()
	rel, err := svc.GetOrFetchFavicon(context.Background(), "site.test")
	if err != nil {
		t.Fatalf("concurrent fallback favicon: %v", err)
	}
	if !strings.HasPrefix(rel, "icons/favicon/") {
		t.Fatalf("unexpected cache path: %q", rel)
	}
	if elapsed := time.Since(start); elapsed >= 1500*time.Millisecond {
		t.Fatalf("fallbacks should run concurrently, elapsed %v", elapsed)
	}
	select {
	case <-slowCancelled:
	case <-time.After(2 * time.Second):
		t.Fatal("slow fallback request should be cancelled after the first success")
	}
}

func TestPurgeOrphanIconsKeepsFaviconCache(t *testing.T) {
	svc, st := newCacheTestService(t)
	dom, err := CleanDomain("example.com")
	if err != nil {
		t.Fatalf("clean domain: %v", err)
	}
	rel, err := svc.saveFaviconCache(dom, cacheTestPNG, "icon.png")
	if err != nil {
		t.Fatalf("save favicon cache: %v", err)
	}

	removed, _, err := svc.PurgeOrphanIcons()
	if err != nil {
		t.Fatalf("purge orphan icons: %v", err)
	}
	if removed != 0 {
		t.Fatalf("favicon cache should not be purged, removed %d files", removed)
	}
	if _, err := os.Stat(cacheFilePath(st, rel)); err != nil {
		t.Fatalf("favicon cache file should remain: %v", err)
	}
}

// newToggleFaviconService 返回一个可切换投稿成功与否的远端站点：serving 为 true 时返回有效图标。
// 公共图标兜底已关闭且拨号固定指向该站点，结果不受外网影响。
func newToggleFaviconService(t *testing.T) (*Service, *atomic.Int32, string, func(bool)) {
	t.Helper()
	var hits atomic.Int32
	var serving atomic.Bool
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if !serving.Load() {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		if r.URL.Path == "/" {
			_, _ = w.Write([]byte(`<html><head><link rel="icon" href="/icon.png"></head></html>`))
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(cacheTestPNG)
	}))
	t.Cleanup(ts.Close)

	svc, _ := newCacheTestService(t)
	policy, _ := svc.fetchRuntime()
	policy.FaviconFallbacks = nil
	svc.fetchPolicy = policy

	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	svc.fetchClient = newSafeHTTPClientWith(2*time.Second, fakeOutboundResolver{
		"toggle.test": {net.ParseIP("8.8.8.8")},
	}, dial)
	return svc, &hits, "toggle.test", serving.Store
}

func TestGetOrFetchFaviconCoolsDownAfterFailure(t *testing.T) {
	svc, hits, domain, setServing := newToggleFaviconService(t)

	if _, err := svc.GetOrFetchFavicon(context.Background(), domain); !errors.Is(err, ErrFaviconNotFound) {
		t.Fatalf("first request err = %v, want ErrFaviconNotFound", err)
	}
	firstHits := hits.Load()
	if firstHits == 0 {
		t.Fatal("first request should reach the remote site")
	}

	// 远端已恢复可抓取，但冷却期内仍不应回源，也不能拿到图标。
	setServing(true)
	if _, err := svc.GetOrFetchFavicon(context.Background(), domain); !errors.Is(err, ErrFaviconNotFound) {
		t.Fatalf("cooldown request err = %v, want ErrFaviconNotFound", err)
	}
	if hits.Load() != firstHits {
		t.Fatalf("cooldown should skip remote fetch, hits %d -> %d", firstHits, hits.Load())
	}
}

func TestGetOrFetchFaviconRetriesAfterCooldown(t *testing.T) {
	svc, hits, domain, setServing := newToggleFaviconService(t)

	if _, err := svc.GetOrFetchFavicon(context.Background(), domain); !errors.Is(err, ErrFaviconNotFound) {
		t.Fatalf("first request err = %v, want ErrFaviconNotFound", err)
	}
	firstHits := hits.Load()

	// 把失败时间推到冷却窗口之外，远端已恢复，下一次请求应重新回源并成功。
	svc.faviconMu.Lock()
	flight := svc.faviconFetch[domain]
	svc.faviconMu.Unlock()
	if flight == nil {
		t.Fatal("failed fetch should be remembered during cooldown")
	}
	flight.stateMu.Lock()
	flight.failedTime = time.Now().Add(-2 * FaviconRetryDelay)
	flight.stateMu.Unlock()
	setServing(true)

	path, err := svc.GetOrFetchFavicon(context.Background(), domain)
	if err != nil {
		t.Fatalf("retry after cooldown err = %v, want success", err)
	}
	if !strings.HasPrefix(path, "icons/favicon/") {
		t.Fatalf("retry cache path = %q, want icons/favicon prefix", path)
	}
	if hits.Load() <= firstHits {
		t.Fatal("expired cooldown should fetch the remote site again")
	}
}

func TestGetOrFetchFaviconSharesInFlightFetch(t *testing.T) {
	var hits atomic.Int32
	// 首个首页请求阻塞在远端，直到全部调用者都已进入 GetOrFetchFavicon。
	reached := make(chan struct{})
	release := make(chan struct{})
	var once sync.Once
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if r.URL.Path == "/" {
			once.Do(func() { close(reached) })
			<-release
			_, _ = w.Write([]byte(`<html><head><link rel="icon" href="/icon.png"></head></html>`))
			return
		}
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(cacheTestPNG)
	}))
	defer ts.Close()

	svc, _ := newCacheTestService(t)
	policy, _ := svc.fetchRuntime()
	policy.FaviconFallbacks = nil
	svc.fetchPolicy = policy

	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	svc.fetchClient = newSafeHTTPClientWith(30*time.Second, fakeOutboundResolver{
		"shared.test": {net.ParseIP("8.8.8.8")},
	}, dial)

	const callers = 5
	results := make(chan string, callers)
	errs := make(chan error, callers)
	for range callers {
		go func() {
			path, err := svc.GetOrFetchFavicon(context.Background(), "shared.test")
			results <- path
			errs <- err
		}()
	}

	// 首个请求已进入远端抓取，此时剩余调用者必然看到在途记录。
	<-reached
	time.Sleep(200 * time.Millisecond)
	close(release)

	var want string
	for i := range callers {
		path := <-results
		if err := <-errs; err != nil {
			t.Fatalf("caller %d err = %v", i, err)
		}
		if i == 0 {
			want = path
		}
		if path != want {
			t.Fatalf("caller %d path = %q, want %q", i, path, want)
		}
	}

	// 一个首页请求 + 一个图标请求，并发请求共享同一次抓取。
	if got := hits.Load(); got != 2 {
		t.Fatalf("remote hits = %d, want 2 (shared fetch)", got)
	}
}
