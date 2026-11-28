package store

import (
	"database/sql"
	"path/filepath"
	"testing"
)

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
