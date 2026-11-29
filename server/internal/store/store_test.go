package store

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"
)

func TestMigrateUnifyIconDirs(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "nextnav.db")
	legacy, err := sql.Open("sqlite", "file:"+filepath.ToSlash(dbPath))
	if err != nil {
		t.Fatalf("open legacy db: %v", err)
	}
	body, err := migrationFS.ReadFile("migrations/0001_init.sql")
	if err != nil {
		t.Fatalf("read init migration: %v", err)
	}
	if _, err := legacy.Exec(string(body)); err != nil {
		t.Fatalf("apply init migration: %v", err)
	}
	if _, err := legacy.Exec(`PRAGMA user_version = 11`); err != nil {
		t.Fatalf("set user_version: %v", err)
	}
	statements := []string{
		`INSERT INTO setting(key, value, updated_at) VALUES('site.logo_path', 'icons/33/44/3333333333333333.png', 1)`,
		`INSERT INTO category(id, name, icon_path, sort, created_at, updated_at) VALUES(1, 'c', 'icons/11/22/1111111111111111.png', 10, 1, 1)`,
		`INSERT INTO link(id, category_id, title, url, icon_path, title_norm, host, search_text, created_at, updated_at)
		 VALUES(1, 1, 'L', 'https://a.test', 'icons/ab/cd/0000000000000000.png', 'l', 'a.test', 'l a.test', 1, 1)`,
	}
	for _, stmt := range statements {
		if _, err := legacy.Exec(stmt); err != nil {
			t.Fatalf("seed legacy row: %v", err)
		}
	}
	if err := legacy.Close(); err != nil {
		t.Fatalf("close legacy db: %v", err)
	}

	legacyFiles := []string{
		filepath.Join("icons", "ab", "cd", "0000000000000000.png"),
		filepath.Join("favicon-cache", "aa", "bb", "cache.png"),
	}
	for _, rel := range legacyFiles {
		full := filepath.Join(dir, rel)
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatalf("mkdir %s: %v", rel, err)
		}
		if err := os.WriteFile(full, []byte("icon"), 0o644); err != nil {
			t.Fatalf("write %s: %v", rel, err)
		}
	}

	assertMigrated := func(st *Store) {
		t.Helper()
		checks := []struct {
			query string
			want  string
		}{
			{`SELECT icon_path FROM link WHERE id = 1`, "icons/asset/ab/cd/0000000000000000.png"},
			{`SELECT icon_path FROM category WHERE id = 1`, "icons/asset/11/22/1111111111111111.png"},
			{`SELECT value FROM setting WHERE key = 'site.logo_path'`, "icons/asset/33/44/3333333333333333.png"},
		}
		for _, check := range checks {
			var got string
			if err := st.DB.QueryRow(check.query).Scan(&got); err != nil {
				t.Fatalf("query %s: %v", check.query, err)
			}
			if got != check.want {
				t.Fatalf("path = %q, want %q", got, check.want)
			}
		}
		newFiles := []string{
			filepath.Join("icons", "asset", "ab", "cd", "0000000000000000.png"),
			filepath.Join("icons", "favicon", "aa", "bb", "cache.png"),
		}
		for _, rel := range newFiles {
			if _, err := os.Stat(filepath.Join(dir, rel)); err != nil {
				t.Fatalf("migrated file %s missing: %v", rel, err)
			}
		}
		if _, err := os.Stat(filepath.Join(dir, "favicon-cache")); !os.IsNotExist(err) {
			t.Fatalf("old favicon-cache dir should be gone, stat err = %v", err)
		}
	}

	st, err := Open(dir)
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	assertMigrated(st)
	if err := st.Close(); err != nil {
		t.Fatalf("close store: %v", err)
	}

	st2, err := Open(dir)
	if err != nil {
		t.Fatalf("reopen store: %v", err)
	}
	defer st2.Close()
	assertMigrated(st2)
}

func TestMigrateDropLinkCheck(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "nextnav.db")
	dsn := "file:" + filepath.ToSlash(dbPath) + "?_pragma=foreign_keys(1)"
	legacy, err := sql.Open("sqlite", dsn)
	if err != nil {
		t.Fatalf("open legacy db: %v", err)
	}

	for _, name := range []string{
		"0001_init.sql",
		"0002_category_description.sql",
		"0003_link_unique_url.sql",
		"0004_drop_pinyin.sql",
		"0005_drop_clicks.sql",
		"0006_favicon_cache.sql",
		"0007_link_icon_url.sql",
		"0008_drop_is_sample.sql",
	} {
		body, err := migrationFS.ReadFile("migrations/" + name)
		if err != nil {
			t.Fatalf("read %s: %v", name, err)
		}
		if _, err := legacy.Exec(string(body)); err != nil {
			t.Fatalf("apply %s: %v", name, err)
		}
	}
	if _, err := legacy.Exec(`PRAGMA user_version = 8`); err != nil {
		t.Fatalf("set user_version: %v", err)
	}
	if _, err := legacy.Exec(`INSERT INTO category(id, name, sort, created_at, updated_at) VALUES(1, 'c', 10, 1, 1)`); err != nil {
		t.Fatalf("insert category: %v", err)
	}
	if _, err := legacy.Exec(`INSERT INTO link(id, category_id, title, url, title_norm, host, search_text, created_at, updated_at)
		VALUES(1, 1, 'L', 'https://a.test', 'l', 'a.test', 'l a.test', 1, 1)`); err != nil {
		t.Fatalf("insert link: %v", err)
	}
	if _, err := legacy.Exec(`INSERT INTO link_check(link_id, ok, http_status, latency_ms, error_type, checked_at)
		VALUES(1, 1, 200, 50, NULL, 1000), (1, 0, 503, 900, 'http', 2000)`); err != nil {
		t.Fatalf("insert checks: %v", err)
	}
	if err := legacy.Close(); err != nil {
		t.Fatalf("close legacy db: %v", err)
	}

	st, err := Open(dir)
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	var httpStatus sql.NullInt64
	var latencyMs sql.NullInt64
	var errorType sql.NullString
	if err := st.DB.QueryRow(`SELECT http_status, latency_ms, error_type FROM link WHERE id = 1`).
		Scan(&httpStatus, &latencyMs, &errorType); err != nil {
		t.Fatalf("scan migrated link: %v", err)
	}
	if !httpStatus.Valid || httpStatus.Int64 != 503 || !latencyMs.Valid || latencyMs.Int64 != 900 {
		t.Fatalf("latest check not backfilled: http=%v latency=%v", httpStatus, latencyMs)
	}
	if !errorType.Valid || errorType.String != "http" {
		t.Fatalf("unexpected error type: %v", errorType)
	}
	var count int
	if err := st.DB.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'link_check'`).Scan(&count); err != nil {
		t.Fatalf("query sqlite_master: %v", err)
	}
	if count != 0 {
		t.Fatalf("link_check table still exists")
	}
	if err := st.DB.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'favicon_cache'`).Scan(&count); err != nil {
		t.Fatalf("query sqlite_master: %v", err)
	}
	if count != 0 {
		t.Fatalf("favicon_cache table still exists")
	}
}

func TestBackupRoundTripPreservesLinkIcons(t *testing.T) {
	st, err := Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	catID, err := st.CreateCategory(&Category{Name: "c", Sort: 10})
	if err != nil {
		t.Fatalf("create category: %v", err)
	}
	iconPath := "icons/asset/ab/cd/0000000000000000.png"
	iconSource := "upload"
	iconURL := "https://cdn.test/icon.png"
	if _, err := st.CreateLink(&Link{
		CategoryID: catID,
		Title:      "L",
		URL:        "https://a.test",
		IconPath:   &iconPath,
		IconSource: &iconSource,
		IconURL:    &iconURL,
		Sort:       10,
		TitleNorm:  "l",
		Host:       "a.test",
		SearchText: "l a.test",
	}); err != nil {
		t.Fatalf("create link: %v", err)
	}

	data, err := st.ExportData()
	if err != nil {
		t.Fatalf("export: %v", err)
	}
	if len(data.Links) != 1 {
		t.Fatalf("exported links = %d, want 1", len(data.Links))
	}
	exported := data.Links[0]
	if exported.IconPath == nil || *exported.IconPath != iconPath ||
		exported.IconSource == nil || *exported.IconSource != iconSource ||
		exported.IconURL == nil || *exported.IconURL != iconURL {
		t.Fatalf("export lost link icons: %+v", exported)
	}

	if _, err := st.DB.Exec(`DELETE FROM link`); err != nil {
		t.Fatalf("clear links: %v", err)
	}
	if _, err := st.DB.Exec(`DELETE FROM category`); err != nil {
		t.Fatalf("clear categories: %v", err)
	}
	if _, err := st.ImportData(data, "overwrite"); err != nil {
		t.Fatalf("import: %v", err)
	}
	links, err := st.ListLinks(true)
	if err != nil || len(links) != 1 {
		t.Fatalf("list restored links: len=%d err=%v", len(links), err)
	}
	restored := links[0]
	if restored.IconPath == nil || *restored.IconPath != iconPath ||
		restored.IconSource == nil || *restored.IconSource != iconSource ||
		restored.IconURL == nil || *restored.IconURL != iconURL {
		t.Fatalf("import lost link icons: path=%v source=%v url=%v", restored.IconPath, restored.IconSource, restored.IconURL)
	}
}

func TestBackupImportRejectsUnsafeIconPath(t *testing.T) {
	st, err := Open(t.TempDir())
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

	unsafe := "icons/asset/../../etc/passwd"
	data := &BackupData{
		Categories: []BackupCategory{{ID: 1, Name: "c"}},
		Links: []BackupLink{{
			CategoryID: 1,
			Title:      "L",
			URL:        "https://a.test",
			IconPath:   &unsafe,
			IconSource: strPtr("upload"),
		}},
	}
	if _, err := st.ImportData(data, "overwrite"); err != nil {
		t.Fatalf("import: %v", err)
	}
	links, err := st.ListLinks(true)
	if err != nil || len(links) != 1 {
		t.Fatalf("list restored links: len=%d err=%v", len(links), err)
	}
	if links[0].IconPath != nil {
		t.Fatalf("unsafe icon path was imported: %q", *links[0].IconPath)
	}
}

func strPtr(s string) *string { return &s }
