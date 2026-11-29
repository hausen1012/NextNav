package store

import (
	"os"
	"path/filepath"
	"testing"
)

func TestOpenAppliesSchemaIdempotently(t *testing.T) {
	dir := t.TempDir()
	for i := 0; i < 2; i++ {
		st, err := Open(dir)
		if err != nil {
			t.Fatalf("open store #%d: %v", i+1, err)
		}
		if err := st.Close(); err != nil {
			t.Fatalf("close store #%d: %v", i+1, err)
		}
	}

	st, err := Open(dir)
	if err != nil {
		t.Fatalf("reopen store: %v", err)
	}
	defer st.Close()

	for _, table := range []string{"setting", "admin", "category", "link"} {
		var n int
		if err := st.DB.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?`, table).Scan(&n); err != nil {
			t.Fatalf("query table %s: %v", table, err)
		}
		if n != 1 {
			t.Fatalf("table %s missing", table)
		}
	}
	for _, column := range []string{"description", "icon_url", "http_status", "latency_ms", "error_type", "host"} {
		var n int
		if err := st.DB.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('link') WHERE name = ?`, column).Scan(&n); err != nil {
			t.Fatalf("query link column %s: %v", column, err)
		}
		if n != 1 {
			t.Fatalf("link column %s missing", column)
		}
	}
	var legacy int
	if err := st.DB.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('api_token', 'link_check', 'favicon_cache')`).Scan(&legacy); err != nil {
		t.Fatalf("query legacy tables: %v", err)
	}
	if legacy != 0 {
		t.Fatalf("legacy tables still exist: %d", legacy)
	}
}

func TestMigrateIconLayout(t *testing.T) {
	dir := t.TempDir()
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

	st, err := Open(dir)
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()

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
		Host:       "a.test",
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
