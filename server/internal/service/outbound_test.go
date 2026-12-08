package service

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"nextnav/internal/slogx"
	"nextnav/internal/store"
)

type fakeOutboundResolver map[string][]net.IP

func (r fakeOutboundResolver) LookupIPAddr(ctx context.Context, host string) ([]net.IPAddr, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	ips, ok := r[host]
	if !ok {
		return nil, &net.DNSError{Err: "no such host", Name: host}
	}
	result := make([]net.IPAddr, 0, len(ips))
	for _, ip := range ips {
		result = append(result, net.IPAddr{IP: ip})
	}
	return result, nil
}

func TestSafeHTTPClientBlocksPrivateAddress(t *testing.T) {
	var hits atomic.Int32
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		_, _ = w.Write([]byte("private"))
	}))
	defer ts.Close()

	client := newSafeHTTPClient(time.Second)
	resp, err := client.Get(ts.URL)
	if resp != nil {
		_ = resp.Body.Close()
	}
	if !errors.Is(err, errBlockedOutboundAddress) {
		t.Fatalf("expected blocked outbound address, got %v", err)
	}
	if got := hits.Load(); got != 0 {
		t.Fatalf("expected no requests to private target, got %d", got)
	}
}

func TestSafeHTTPClientDialsResolvedPublicAddress(t *testing.T) {
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("ok"))
	}))
	defer ts.Close()

	var dialed []string
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		dialed = append(dialed, address)
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	resolver := fakeOutboundResolver{"public.test": {net.ParseIP("8.8.8.8")}}
	client := newSafeHTTPClientWith(time.Second, resolver, dial)

	resp, err := client.Get("http://public.test/")
	if err != nil {
		t.Fatalf("get public test: %v", err)
	}
	_ = resp.Body.Close()
	if len(dialed) != 1 || dialed[0] != "8.8.8.8:80" {
		t.Fatalf("expected dial to resolved public IP, got %v", dialed)
	}
}

func TestSafeHTTPClientSkipsPrivateDNSResults(t *testing.T) {
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("ok"))
	}))
	defer ts.Close()

	var dialed []string
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		dialed = append(dialed, address)
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	resolver := fakeOutboundResolver{
		"public.test": {net.ParseIP("127.0.0.1"), net.ParseIP("8.8.8.8")},
	}
	client := newSafeHTTPClientWith(time.Second, resolver, dial)

	resp, err := client.Get("http://public.test/")
	if err != nil {
		t.Fatalf("get public test: %v", err)
	}
	_ = resp.Body.Close()
	if len(dialed) != 1 || dialed[0] != "8.8.8.8:80" {
		t.Fatalf("expected only public IP to be dialed, got %v", dialed)
	}
}

func TestSafeHTTPClientDialsDNSProxyFakeIP(t *testing.T) {
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("ok"))
	}))
	defer ts.Close()

	var dialed []string
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		dialed = append(dialed, address)
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	resolver := fakeOutboundResolver{"public.test": {net.ParseIP("198.18.1.245")}}
	client := newSafeHTTPClientWith(time.Second, resolver, dial)

	resp, err := client.Get("http://public.test/")
	if err != nil {
		t.Fatalf("get fake-ip target: %v", err)
	}
	_ = resp.Body.Close()
	if len(dialed) != 1 || dialed[0] != "198.18.1.245:80" {
		t.Fatalf("expected dial to fake-ip address, got %v", dialed)
	}
}

func TestSafeHTTPClientBlocksFakeIPLiteral(t *testing.T) {
	var dialed []string
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		dialed = append(dialed, address)
		return (&net.Dialer{}).DialContext(ctx, network, address)
	}
	resolver := fakeOutboundResolver{"198.18.1.245": {net.ParseIP("198.18.1.245")}}
	client := newSafeHTTPClientWith(time.Second, resolver, dial)

	resp, err := client.Get("http://198.18.1.245/")
	if resp != nil {
		_ = resp.Body.Close()
	}
	if !errors.Is(err, errBlockedOutboundAddress) {
		t.Fatalf("expected blocked fake-ip literal, got %v", err)
	}
	if len(dialed) != 0 {
		t.Fatalf("expected no dial to fake-ip literal, got %v", dialed)
	}
}

func TestSafeHTTPClientRejectsPrivateRedirect(t *testing.T) {
	var privateHits atomic.Int32
	var ts *httptest.Server
	ts = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/private" {
			privateHits.Add(1)
			_, _ = w.Write([]byte("private"))
			return
		}
		http.Redirect(w, r, ts.URL+"/private", http.StatusFound)
	}))
	defer ts.Close()

	var dialed []string
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		dialed = append(dialed, address)
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	resolver := fakeOutboundResolver{
		"public.test": {net.ParseIP("8.8.8.8")},
		"127.0.0.1":   {net.ParseIP("127.0.0.1")},
	}
	client := newSafeHTTPClientWith(time.Second, resolver, dial)

	resp, err := client.Get("http://public.test/start")
	if resp != nil {
		_ = resp.Body.Close()
	}
	if !errors.Is(err, errBlockedOutboundAddress) {
		t.Fatalf("expected private redirect to be blocked, got %v", err)
	}
	if got := privateHits.Load(); got != 0 {
		t.Fatalf("expected no requests to redirect target, got %d", got)
	}
	if len(dialed) != 1 || dialed[0] != "8.8.8.8:80" {
		t.Fatalf("expected only initial public address to be dialed, got %v", dialed)
	}
}

func TestSafeHTTPClientCertificateVerificationPolicy(t *testing.T) {
	ts := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("ok"))
	}))
	defer ts.Close()

	policy := defaultFetchPolicy()
	policy.AllowPrivateFetch = true
	client := newSafeHTTPClientForPolicy(policy)

	resp, err := client.Get(ts.URL)
	if err != nil {
		t.Fatalf("default policy should ignore certificate errors: %v", err)
	}
	_ = resp.Body.Close()

	policy.InsecureSkipVerify = false
	client = newSafeHTTPClientForPolicy(policy)
	resp, err = client.Get(ts.URL)
	if resp != nil {
		_ = resp.Body.Close()
	}
	if err == nil {
		t.Fatal("expected certificate verification error")
	}
}

func TestValidateOutboundURL(t *testing.T) {
	tests := []struct {
		raw string
		ok  bool
	}{
		{"http://example.com", true},
		{"https://example.com/path", true},
		{"https://[2606:4700:4700::1111]/", true},
		{"file:///etc/passwd", false},
		{"ftp://example.com/file", false},
		{"http:///missing-host", false},
		{"http:example.com", false},
		{"mailto:user@example.com", false},
	}
	for _, tt := range tests {
		t.Run(tt.raw, func(t *testing.T) {
			u, err := url.Parse(tt.raw)
			if err != nil {
				t.Fatalf("parse url: %v", err)
			}
			err = validateOutboundURL(u)
			if tt.ok && err != nil {
				t.Fatalf("expected allowed url, got %v", err)
			}
			if !tt.ok && !errors.Is(err, errBlockedOutboundAddress) {
				t.Fatalf("expected blocked url, got %v", err)
			}
		})
	}
}

func TestIsPublicOutboundIP(t *testing.T) {
	tests := []struct {
		ip   string
		want bool
	}{
		{"8.8.8.8", true},
		{"1.1.1.1", true},
		{"2606:4700:4700::1111", true},
		{"10.0.0.1", false},
		{"100.64.0.1", false},
		{"127.0.0.1", false},
		{"169.254.1.1", false},
		{"172.16.0.1", false},
		{"192.0.2.1", false},
		{"192.168.1.1", false},
		{"198.18.0.1", false},
		{"224.0.0.1", false},
		{"240.0.0.1", false},
		{"::", false},
		{"::1", false},
		{"::127.0.0.1", false},
		{"::ffff:127.0.0.1", false},
		{"64:ff9b::808:808", false},
		{"64:ff9b:1::1", false},
		{"100::1", false},
		{"2001:db8::1", false},
		{"2002:7f00:1::", false},
		{"fc00::1", false},
		{"fe80::1", false},
		{"ff02::1", false},
	}
	for _, tt := range tests {
		t.Run(tt.ip, func(t *testing.T) {
			if got := isPublicOutboundIP(net.ParseIP(tt.ip)); got != tt.want {
				t.Fatalf("isPublicOutboundIP(%q) = %v, want %v", tt.ip, got, tt.want)
			}
		})
	}
}

func TestFetchMetaBlocksPrivateIcon(t *testing.T) {
	var iconHits atomic.Int32
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/icon.png" {
			iconHits.Add(1)
			_, _ = w.Write(samplePNG)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(`<title>public page</title><link rel="icon" href="http://private.test/icon.png">`))
	}))
	defer ts.Close()

	var dialed []string
	dial := func(ctx context.Context, network, address string) (net.Conn, error) {
		dialed = append(dialed, address)
		return (&net.Dialer{}).DialContext(ctx, network, ts.Listener.Addr().String())
	}
	resolver := fakeOutboundResolver{
		"public.test":  {net.ParseIP("8.8.8.8")},
		"private.test": {net.ParseIP("127.0.0.1")},
	}
	client := newSafeHTTPClientWith(time.Second, resolver, dial)

	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()
	svc := New(st)
	svc.fetchClient = client

	res, err := svc.FetchMeta("http://public.test/")
	if err != nil {
		t.Fatalf("fetch meta failed: %v", err)
	}
	if res.Title != "public page" {
		t.Fatalf("expected page metadata, got %+v", res)
	}
	if res.IconPath != nil || res.IconURL != nil {
		t.Fatalf("expected private icon to be omitted, got %+v", res)
	}
	if got := iconHits.Load(); got != 0 {
		t.Fatalf("expected no requests to private icon, got %d", got)
	}
	if len(dialed) != 1 || dialed[0] != "8.8.8.8:80" {
		t.Fatalf("expected only public page address to be dialed, got %v", dialed)
	}
}

func TestGetOrFetchFaviconBlocksPrivateAddress(t *testing.T) {
	var hits atomic.Int32
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(samplePNG)
	}))
	defer ts.Close()

	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	// 隔离公网兜底，仅验证出站安全策略拦截私有地址。
	policy, _ := svc.fetchRuntime()
	policy.FaviconFallbacks = nil
	svc.fetchPolicy = policy
	domain := strings.TrimPrefix(ts.URL, "http://")
	if _, err := svc.GetOrFetchFavicon(context.Background(), domain); !errors.Is(err, ErrFaviconNotFound) {
		t.Fatalf("expected favicon not found for blocked target, got %v", err)
	}
	if got := hits.Load(); got != 0 {
		t.Fatalf("expected no requests to private favicon target, got %d", got)
	}
}

func TestGetOrFetchFaviconAllowsPrivateWhenEnabled(t *testing.T) {
	var hits atomic.Int32
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		w.Header().Set("Content-Type", "image/png")
		_, _ = w.Write(samplePNG)
	}))
	defer ts.Close()

	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	allow := PrivateAccessAll
	if _, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{PrivateAccess: &allow}); err != nil {
		t.Fatalf("enable private fetch: %v", err)
	}
	// 隔离公网兜底，仅验证开关开启后可回源私有地址。
	policy, _ := svc.fetchRuntime()
	policy.FaviconFallbacks = nil
	svc.fetchPolicy = policy

	domain := strings.TrimPrefix(ts.URL, "http://")
	iconPath, err := svc.GetOrFetchFavicon(context.Background(), domain)
	if err != nil {
		t.Fatalf("expected favicon fetched from private target, got %v", err)
	}
	if iconPath == "" {
		t.Fatal("expected cached icon path")
	}
	if got := hits.Load(); got == 0 {
		t.Fatal("expected requests to private favicon target")
	}
}

func TestSafeHTTPClientUsesConfiguredProxy(t *testing.T) {
	var hits atomic.Int32
	var gotURL string
	proxy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		gotURL = r.URL.String()
		w.WriteHeader(http.StatusOK)
	}))
	defer proxy.Close()

	u, err := url.Parse(proxy.URL)
	if err != nil {
		t.Fatalf("parse proxy url: %v", err)
	}
	policy := defaultFetchPolicy()
	policy.ProxyURL = u
	client := newSafeHTTPClientForPolicy(policy)

	resp, err := client.Get("http://public.test/proxied")
	if err != nil {
		t.Fatalf("get via proxy: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("unexpected status: %d", resp.StatusCode)
	}
	if got := hits.Load(); got != 1 {
		t.Fatalf("expected proxy to receive one request, got %d", got)
	}
	if gotURL != "http://public.test/proxied" {
		t.Fatalf("unexpected proxied URL: %q", gotURL)
	}
}

func TestSafeHTTPClientProxyStillValidatesTarget(t *testing.T) {
	proxy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer proxy.Close()

	u, err := url.Parse(proxy.URL)
	if err != nil {
		t.Fatalf("parse proxy url: %v", err)
	}
	policy := defaultFetchPolicy()
	policy.ProxyURL = u
	client := newSafeHTTPClientForPolicy(policy)

	resp, err := client.Get("file:///etc/passwd")
	if resp != nil {
		_ = resp.Body.Close()
	}
	if !errors.Is(err, errBlockedOutboundAddress) {
		t.Fatalf("expected blocked outbound address, got %v", err)
	}
}

func TestOutboundDebugLogging(t *testing.T) {
	var logBuf bytes.Buffer
	prev := slog.Default()
	slog.SetDefault(slog.New(slogx.NewConsoleHandler(&logBuf, slog.LevelDebug)))
	t.Cleanup(func() {
		slog.SetDefault(prev)
	})

	proxyURL, err := url.Parse("http://user:secret-pass@127.0.0.1:7890")
	if err != nil {
		t.Fatalf("parse proxy url: %v", err)
	}
	if got := proxyRedacted(nil); got != "direct" {
		t.Fatalf("expected direct for nil proxy, got %q", got)
	}
	if got := proxyRedacted(proxyURL); got != "http://user:xxxxx@127.0.0.1:7890" {
		t.Fatalf("expected redacted proxy, got %q", got)
	}

	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() {
		_ = st.Close()
	})
	svc := New(st)
	svc.fetchMu.Lock()
	svc.fetchPolicy.ProxyURL = proxyURL
	svc.fetchPolicy.MetaTimeout = 100 * time.Millisecond
	svc.fetchPolicy.FaviconTimeout = 100 * time.Millisecond
	svc.fetchPolicy.HealthTimeout = 100 * time.Millisecond
	svc.fetchPolicy.FaviconFallbacks = nil
	svc.fetchMu.Unlock()

	_, _ = svc.FetchMeta("https://127.0.0.1:1")
	_, _ = svc.GetOrFetchFavicon(context.Background(), "127.0.0.1")
	if _, err := svc.StartCheckAll(); err != nil {
		t.Fatalf("start check all: %v", err)
	}
	deadline := time.Now().Add(2 * time.Second)
	for svc.GetCheckStatus().Running && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	_, _, _, _, _ = svc.PerformCheck("http://127.0.0.1:1")

	logs := logBuf.String()
	for _, want := range []string{
		"获取网站信息请求",
		"获取网站图标请求",
		"开始全站健康检测",
		"proxy=http://user:xxxxx@127.0.0.1:7890",
	} {
		if got := strings.Count(logs, want); got < 1 {
			t.Fatalf("expected logs to contain %q, got:\n%s", want, logs)
		}
	}
	for _, entry := range []string{"获取网站信息请求", "获取网站图标请求", "开始全站健康检测"} {
		if got := strings.Count(logs, entry); got != 1 {
			t.Fatalf("expected %q once, got %d:\n%s", entry, got, logs)
		}
	}
	if strings.Contains(logs, "健康检查请求") {
		t.Fatalf("expected per-link check not to log request config, got:\n%s", logs)
	}
	if strings.Contains(logs, "secret-pass") {
		t.Fatalf("expected proxy password to be redacted in logs, got:\n%s", logs)
	}
}
