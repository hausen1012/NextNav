package service

import (
	"strings"
	"testing"
	"time"

	"nextnav/internal/store"
)

func TestFetchSettingsOverrideAndPersist(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	wantEmpty := FetchSettingsDTO{CheckInterval: defaultCheckInterval, PrivateAccess: PrivateAccessHealth, InsecureSkipVerify: true}
	if got := svc.GetFetchSettings(); got != wantEmpty {
		t.Fatalf("expected unconfigured overrides to be empty, got %+v", got)
	}
	if policy, _ := svc.fetchRuntime(); policy.HTMLUserAgent != defaultRequestUserAgent || policy.MetaTimeout != 10*time.Second || policy.HealthConcurrency != 5 {
		t.Fatalf("expected runtime policy defaults, got %+v", policy)
	}

	ua := "test-ua"
	metaTimeout := 1500
	workers := 3
	updated, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{
		HTMLUserAgent:     &ua,
		MetaTimeoutMs:     &metaTimeout,
		HealthConcurrency: &workers,
	})
	if err != nil {
		t.Fatalf("update fetch settings: %v", err)
	}
	if updated.HTMLUserAgent != ua || updated.MetaTimeoutMs != metaTimeout || updated.HealthConcurrency != workers {
		t.Fatalf("unexpected settings: %+v", updated)
	}

	policy, _ := svc.fetchRuntime()
	if policy.HTMLUserAgent != ua || policy.MetaTimeout != 1500*time.Millisecond || policy.HealthConcurrency != workers {
		t.Fatalf("runtime policy not updated: %+v", policy)
	}

	restarted := New(st)
	if got := restarted.GetFetchSettings(); got != updated {
		t.Fatalf("settings not persisted: got %+v, want %+v", got, updated)
	}
}

func TestFetchSettingsResetToDefault(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	ua := "temporary-ua"
	metaTimeout := 9000
	if _, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{
		HTMLUserAgent: &ua,
		MetaTimeoutMs: &metaTimeout,
	}); err != nil {
		t.Fatalf("set overrides: %v", err)
	}

	empty := ""
	zero := 0
	reset, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{
		HTMLUserAgent: &empty,
		MetaTimeoutMs: &zero,
	})
	if err != nil {
		t.Fatalf("reset overrides: %v", err)
	}
	wantEmpty := FetchSettingsDTO{CheckInterval: defaultCheckInterval, PrivateAccess: PrivateAccessHealth, InsecureSkipVerify: true}
	if reset != wantEmpty {
		t.Fatalf("expected empty overrides after reset, got %+v", reset)
	}
	if policy, _ := svc.fetchRuntime(); policy.HTMLUserAgent != defaultRequestUserAgent || policy.MetaTimeout != 10*time.Second {
		t.Fatalf("expected runtime policy restored to defaults, got %+v", policy)
	}
}

func TestFetchSettingsPrivateAccess(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	if got := svc.GetFetchSettings().PrivateAccess; got != PrivateAccessHealth {
		t.Fatalf("expected default private access %q, got %q", PrivateAccessHealth, got)
	}
	policy, _ := svc.fetchRuntime()
	if !policy.HealthAllowPrivate || policy.AllowPrivateFetch {
		t.Fatalf("default policy should allow health checks only: health=%v fetch=%v",
			policy.HealthAllowPrivate, policy.AllowPrivateFetch)
	}

	cases := []struct {
		mode      string
		health    bool
		fetch     bool
		healthKey string
		fetchKey  string
	}{
		{PrivateAccessAll, true, true, "", "1"},
		{PrivateAccessNone, false, false, "0", ""},
		{PrivateAccessHealth, true, false, "", ""},
	}
	for _, tc := range cases {
		mode := tc.mode
		if _, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{PrivateAccess: &mode}); err != nil {
			t.Fatalf("set private access %q: %v", tc.mode, err)
		}
		if got := svc.GetFetchSettings().PrivateAccess; got != tc.mode {
			t.Fatalf("private access = %q, want %q", got, tc.mode)
		}
		policy, _ := svc.fetchRuntime()
		if policy.HealthAllowPrivate != tc.health || policy.AllowPrivateFetch != tc.fetch {
			t.Fatalf("policy for %q: health=%v fetch=%v", tc.mode, policy.HealthAllowPrivate, policy.AllowPrivateFetch)
		}
		if got := New(st).GetFetchSettings().PrivateAccess; got != tc.mode {
			t.Fatalf("private access %q not persisted, got %q", tc.mode, got)
		}
		if got := st.GetSetting(settingFetchHealthPrivate, ""); got != tc.healthKey {
			t.Fatalf("health key for %q = %q, want %q", tc.mode, got, tc.healthKey)
		}
		if got := st.GetSetting(settingFetchAllowPrivate, ""); got != tc.fetchKey {
			t.Fatalf("fetch key for %q = %q, want %q", tc.mode, got, tc.fetchKey)
		}
	}
}

func TestFetchSettingsValidation(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()
	svc := New(st)

	longUA := strings.Repeat("a", maxFetchUALength+1)
	newlineUA := "ua\r\ninjected"
	lowTimeout := 50
	highTimeout := 200000
	lowBytes := 100
	highBytes := 20 * 1024 * 1024
	highWorkers := maxFetchWorkers + 1
	badInterval := "every-day"
	badProxyScheme := "ftp://proxy.example.com:21"
	badProxyHost := "http://"
	badProxyNewline := "http://127.0.0.1:7890\ninjected"
	tooLongProxy := "http://" + strings.Repeat("a", maxProxyURLLength) + ":80"
	badPrivateAccess := "lan"
	badFallbackScheme := "ftp://icons.test/{domain}"
	spacedFallback := "https://icons.test/{domain} extra"
	tooManyFallbacks := strings.Repeat("https://icons.test/{domain}\n", maxFaviconFallbacks+1)

	tests := []struct {
		name  string
		input UpdateFetchSettingsInput
	}{
		{"long ua", UpdateFetchSettingsInput{HTMLUserAgent: &longUA}},
		{"newline ua", UpdateFetchSettingsInput{HTMLUserAgent: &newlineUA}},
		{"low timeout", UpdateFetchSettingsInput{MetaTimeoutMs: &lowTimeout}},
		{"high timeout", UpdateFetchSettingsInput{HealthTimeoutMs: &highTimeout}},
		{"low bytes", UpdateFetchSettingsInput{HTMLMaxBytes: &lowBytes}},
		{"high bytes", UpdateFetchSettingsInput{IconMaxBytes: &highBytes}},
		{"high workers", UpdateFetchSettingsInput{HealthConcurrency: &highWorkers}},
		{"invalid interval", UpdateFetchSettingsInput{CheckInterval: &badInterval}},
		{"bad proxy scheme", UpdateFetchSettingsInput{ProxyURL: &badProxyScheme}},
		{"bad proxy host", UpdateFetchSettingsInput{ProxyURL: &badProxyHost}},
		{"bad proxy newline", UpdateFetchSettingsInput{ProxyURL: &badProxyNewline}},
		{"too long proxy", UpdateFetchSettingsInput{ProxyURL: &tooLongProxy}},
		{"bad private access", UpdateFetchSettingsInput{PrivateAccess: &badPrivateAccess}},
		{"bad fallback scheme", UpdateFetchSettingsInput{FaviconFallbacks: &badFallbackScheme}},
		{"spaced fallback", UpdateFetchSettingsInput{FaviconFallbacks: &spacedFallback}},
		{"too many fallbacks", UpdateFetchSettingsInput{FaviconFallbacks: &tooManyFallbacks}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := svc.UpdateFetchSettings(tt.input); err == nil {
				t.Fatal("expected validation error")
			}
		})
	}
}

func TestFetchSettingsProxyPersistAndReset(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	proxy := "socks5://user:pass@127.0.0.1:1080"
	updated, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{ProxyURL: &proxy})
	if err != nil {
		t.Fatalf("update proxy setting: %v", err)
	}
	if updated.ProxyURL != proxy {
		t.Fatalf("unexpected proxy setting: %q", updated.ProxyURL)
	}
	policy, _ := svc.fetchRuntime()
	if policy.ProxyURL == nil || policy.ProxyURL.String() != proxy {
		t.Fatalf("runtime proxy not updated: %v", policy.ProxyURL)
	}
	if got := New(st).GetFetchSettings().ProxyURL; got != proxy {
		t.Fatalf("proxy setting not persisted: %q", got)
	}

	backup, err := st.ExportData()
	if err != nil {
		t.Fatalf("export backup: %v", err)
	}
	if _, ok := backup.Settings[settingProxyURL]; ok {
		t.Fatal("proxy credentials must not be exported")
	}

	empty := ""
	reset, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{ProxyURL: &empty})
	if err != nil {
		t.Fatalf("reset proxy setting: %v", err)
	}
	if reset.ProxyURL != "" {
		t.Fatalf("expected proxy reset, got %q", reset.ProxyURL)
	}
	policy, _ = svc.fetchRuntime()
	if policy.ProxyURL != nil {
		t.Fatalf("expected runtime proxy cleared, got %v", policy.ProxyURL)
	}
}

func TestFetchSettingsInsecureSkipVerify(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	if !svc.GetFetchSettings().InsecureSkipVerify {
		t.Fatal("expected certificate verification to be skipped by default")
	}
	if policy, _ := svc.fetchRuntime(); !policy.InsecureSkipVerify {
		t.Fatal("expected runtime policy to skip certificate verification by default")
	}

	disabled := false
	updated, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{InsecureSkipVerify: &disabled})
	if err != nil {
		t.Fatalf("disable certificate verification skip: %v", err)
	}
	if updated.InsecureSkipVerify {
		t.Fatalf("unexpected setting: %+v", updated)
	}
	if policy, _ := svc.fetchRuntime(); policy.InsecureSkipVerify {
		t.Fatal("expected runtime policy to verify certificates")
	}
	if got := st.GetSetting(settingFetchInsecureSkipTLS, ""); got != "0" {
		t.Fatalf("stored value = %q, want %q", got, "0")
	}
	if got := New(st).GetFetchSettings().InsecureSkipVerify; got {
		t.Fatal("disabled state not persisted")
	}

	enabled := true
	reset, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{InsecureSkipVerify: &enabled})
	if err != nil {
		t.Fatalf("reset certificate verification skip: %v", err)
	}
	if !reset.InsecureSkipVerify {
		t.Fatalf("unexpected reset setting: %+v", reset)
	}
	if got := st.GetSetting(settingFetchInsecureSkipTLS, ""); got != "" {
		t.Fatalf("expected default value to clear stored setting, got %q", got)
	}
}

func TestFaviconFallbacksConfigurable(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	if got := svc.GetFetchSettings().FaviconFallbacks; got != "" {
		t.Fatalf("expected empty override by default, got %q", got)
	}
	if policy, _ := svc.fetchRuntime(); strings.Join(policy.FaviconFallbacks, "\n") != strings.Join(defaultFaviconFallbacks, "\n") {
		t.Fatalf("expected built-in fallbacks, got %v", policy.FaviconFallbacks)
	}

	// 空行与重复项被忽略，顺序保持配置顺序。
	custom := "https://icons.test/{domain}\n\nhttps://backup.test/icon?domain={domain}\nhttps://ICONS.test/{domain}"
	updated, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{FaviconFallbacks: &custom})
	if err != nil {
		t.Fatalf("update fallbacks: %v", err)
	}
	if updated.FaviconFallbacks != custom {
		t.Fatalf("unexpected stored fallbacks: %q", updated.FaviconFallbacks)
	}
	want := []string{"https://icons.test/{domain}", "https://backup.test/icon?domain={domain}"}
	if policy, _ := svc.fetchRuntime(); strings.Join(policy.FaviconFallbacks, "\n") != strings.Join(want, "\n") {
		t.Fatalf("runtime fallbacks = %v, want %v", policy.FaviconFallbacks, want)
	}
	if got := New(st).GetFetchSettings().FaviconFallbacks; got != custom {
		t.Fatalf("fallbacks not persisted: %q", got)
	}

	// 清空恢复内置兜底服务。
	empty := ""
	if _, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{FaviconFallbacks: &empty}); err != nil {
		t.Fatalf("reset fallbacks: %v", err)
	}
	if policy, _ := svc.fetchRuntime(); strings.Join(policy.FaviconFallbacks, "\n") != strings.Join(defaultFaviconFallbacks, "\n") {
		t.Fatalf("expected built-in fallbacks after reset, got %v", policy.FaviconFallbacks)
	}
}

func TestParseProxyURL(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		want string
		ok   bool
	}{
		{"http", "http://127.0.0.1:7890", "http://127.0.0.1:7890", true},
		{"https with auth", "https://user:pass@proxy.example.com:443", "https://user:pass@proxy.example.com:443", true},
		{"socks5", "socks5://127.0.0.1:1080", "socks5://127.0.0.1:1080", true},
		{"socks5h", "socks5h://127.0.0.1:1080", "socks5h://127.0.0.1:1080", true},
		{"trim spaces and normalize scheme", "  HTTP://PROXY.EXAMPLE.COM:8080  ", "http://PROXY.EXAMPLE.COM:8080", true},
		{"empty", "  ", "", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			u, err := parseProxyURL(tt.raw)
			if !tt.ok {
				if err == nil {
					t.Fatal("expected validation error")
				}
				return
			}
			if err != nil {
				t.Fatalf("parse proxy url: %v", err)
			}
			got := ""
			if u != nil {
				got = u.String()
			}
			if got != tt.want {
				t.Fatalf("parseProxyURL(%q) = %q, want %q", tt.raw, got, tt.want)
			}
		})
	}
}
