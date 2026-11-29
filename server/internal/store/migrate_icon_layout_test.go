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
