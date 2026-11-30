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
	wantEmpty := FetchSettingsDTO{CheckInterval: defaultCheckInterval, HealthAllowPrivate: true}
	if got := svc.GetFetchSettings(); got != wantEmpty {
		t.Fatalf("expected unconfigured overrides to be empty, got %+v", got)
	}
	if policy, _ := svc.fetchRuntime(); policy.HTMLUserAgent != defaultRequestUserAgent || policy.MetaTimeout != 15*time.Second || policy.HealthConcurrency != 5 {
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
	wantEmpty := FetchSettingsDTO{CheckInterval: defaultCheckInterval, HealthAllowPrivate: true}
	if reset != wantEmpty {
		t.Fatalf("expected empty overrides after reset, got %+v", reset)
	}
	if policy, _ := svc.fetchRuntime(); policy.HTMLUserAgent != defaultRequestUserAgent || policy.MetaTimeout != 15*time.Second {
		t.Fatalf("expected runtime policy restored to defaults, got %+v", policy)
	}
}

func TestFetchSettingsHealthAllowPrivate(t *testing.T) {
	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	if !svc.GetFetchSettings().HealthAllowPrivate {
		t.Fatal("private address checks should be enabled by default")
	}
	if policy, _ := svc.fetchRuntime(); !policy.HealthAllowPrivate {
		t.Fatal("runtime policy should allow private addresses by default")
	}

	deny := false
	if _, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{HealthAllowPrivate: &deny}); err != nil {
		t.Fatalf("disable private address checks: %v", err)
	}
	if svc.GetFetchSettings().HealthAllowPrivate {
		t.Fatal("expected setting to be disabled")
	}
	if policy, _ := svc.fetchRuntime(); policy.HealthAllowPrivate {
		t.Fatal("runtime policy should block private addresses")
	}
	if New(st).GetFetchSettings().HealthAllowPrivate {
		t.Fatal("disabled setting should survive restart")
	}

	allow := true
	if _, err := svc.UpdateFetchSettings(UpdateFetchSettingsInput{HealthAllowPrivate: &allow}); err != nil {
		t.Fatalf("enable private address checks: %v", err)
	}
	if !svc.GetFetchSettings().HealthAllowPrivate {
		t.Fatal("expected setting to be enabled again")
	}
	if policy, _ := svc.fetchRuntime(); !policy.HealthAllowPrivate {
		t.Fatal("runtime policy should allow private addresses again")
	}
	if got := st.GetSetting(settingFetchHealthPrivate, ""); got != "" {
		t.Fatalf("default value should clear the stored override, got %q", got)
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
