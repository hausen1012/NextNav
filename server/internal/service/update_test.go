package service

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"nextnav/internal/buildinfo"
	"nextnav/internal/store"
)

func TestCompareVersions(t *testing.T) {
	cases := []struct {
		name   string
		a      string
		b      string
		want   int
		wantOK bool
	}{
		{name: "相同版本忽略前缀", a: "v1.2.3", b: "1.2.3", want: 0, wantOK: true},
		{name: "次版本更高", a: "1.10.0", b: "1.9.9", want: 1, wantOK: true},
		{name: "修订号更低", a: "1.2.2", b: "1.2.3", want: -1, wantOK: true},
		{name: "位数不足按零补齐", a: "0.1", b: "0.1.0", want: 0, wantOK: true},
		{name: "忽略预发布后缀", a: "1.2.3-beta.1", b: "1.2.3", want: 0, wantOK: true},
		{name: "忽略构建元数据", a: "1.2.3+build.5", b: "1.2.3", want: 0, wantOK: true},
		{name: "开发构建无法比较", a: "dev", b: "1.2.3", want: 0, wantOK: false},
		{name: "提交哈希无法比较", a: "775ac6b", b: "1.2.3", want: 0, wantOK: false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := compareVersions(tc.a, tc.b)
			if ok != tc.wantOK || (ok && got != tc.want) {
				t.Fatalf("compareVersions(%q, %q) = %d, %v; want %d, %v", tc.a, tc.b, got, ok, tc.want, tc.wantOK)
			}
		})
	}
}

func TestIsNewerVersion(t *testing.T) {
	if !isNewerVersion("v1.2.4", "v1.2.3") {
		t.Fatal("v1.2.4 should be newer than v1.2.3")
	}
	if isNewerVersion("v1.2.3", "v1.2.3") {
		t.Fatal("same version must not report update")
	}
	if isNewerVersion("v1.2.3", "dev") {
		t.Fatal("unparsable current version must not report update")
	}
}

func TestCheckUpdateReadsLatestRelease(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if r.Header.Get("User-Agent") == "" {
			t.Error("请求缺少 User-Agent")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"tag_name":"v9.9.9","html_url":"https://example.test/releases/v9.9.9"}`))
	}))
	defer srv.Close()

	restoreReleaseAPI := setReleaseAPIForTest(srv.URL)
	defer restoreReleaseAPI()
	restoreVersion := setVersionForTest("v1.0.0")
	defer restoreVersion()

	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	svc.fetchClient = srv.Client()

	status := svc.CheckUpdate(context.Background())
	if status.Error != "" {
		t.Fatalf("unexpected error: %s", status.Error)
	}
	if status.LatestVersion != "v9.9.9" || status.ReleaseURL != "https://example.test/releases/v9.9.9" {
		t.Fatalf("unexpected release info: %+v", status)
	}
	if !status.HasUpdate || !status.Comparable {
		t.Fatalf("expected update for v1.0.0: %+v", status)
	}
	if status.CheckedAt == 0 {
		t.Fatal("checkedAt must be set after a check")
	}

	// 去重窗口内的重复检查不再请求远端。
	_ = svc.CheckUpdate(context.Background())
	if hits.Load() != 1 {
		t.Fatalf("expected 1 remote request, got %d", hits.Load())
	}
	if cached := svc.GetUpdateStatus(); cached.LatestVersion != "v9.9.9" {
		t.Fatalf("cached status not reused: %+v", cached)
	}
}

func TestCheckUpdateDeduplicatesConcurrentCalls(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		time.Sleep(30 * time.Millisecond)
		_, _ = w.Write([]byte(`{"tag_name":"v2.0.0","html_url":"https://example.test/releases/v2.0.0"}`))
	}))
	defer srv.Close()

	restoreReleaseAPI := setReleaseAPIForTest(srv.URL)
	defer restoreReleaseAPI()
	restoreVersion := setVersionForTest("v1.0.0")
	defer restoreVersion()

	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	svc.fetchClient = srv.Client()

	var wg sync.WaitGroup
	statuses := make([]UpdateStatus, 4)
	for i := range statuses {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			statuses[idx] = svc.CheckUpdate(context.Background())
		}(i)
	}
	wg.Wait()

	if hits.Load() != 1 {
		t.Fatalf("expected single remote request, got %d", hits.Load())
	}
	for _, status := range statuses {
		if !status.HasUpdate || status.LatestVersion != "v2.0.0" {
			t.Fatalf("concurrent caller got stale status: %+v", status)
		}
	}
}

func TestCheckUpdateKeepsLastResultOnFailure(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer srv.Close()

	restoreReleaseAPI := setReleaseAPIForTest(srv.URL)
	defer restoreReleaseAPI()
	restoreVersion := setVersionForTest("v1.0.0")
	defer restoreVersion()

	st, err := store.Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	svc := New(st)
	svc.fetchClient = srv.Client()

	status := svc.CheckUpdate(context.Background())
	if status.Error == "" {
		t.Fatal("expected error message on failed check")
	}
	if status.HasUpdate {
		t.Fatalf("failed check must not report update: %+v", status)
	}
	if status.CurrentVersion != "v1.0.0" {
		t.Fatalf("current version = %q, want v1.0.0", status.CurrentVersion)
	}
}

func setReleaseAPIForTest(url string) func() {
	previous := updateReleaseAPI
	updateReleaseAPI = url
	return func() { updateReleaseAPI = previous }
}

func setVersionForTest(version string) func() {
	previous := buildinfo.Version
	buildinfo.Version = version
	return func() { buildinfo.Version = previous }
}
