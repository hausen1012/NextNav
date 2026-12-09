package service_test

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"nextnav/internal/service"
)

func writeCacheFile(t *testing.T, dataDir string, rel string, data []byte) string {
	t.Helper()
	full := filepath.Join(dataDir, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
		t.Fatalf("create cache dir: %v", err)
	}
	if err := os.WriteFile(full, data, 0o644); err != nil {
		t.Fatalf("write cache file: %v", err)
	}
	return full
}

func TestListIconsReportsReferencesAndReclaimableSpace(t *testing.T) {
	svc, st := newTestService(t)

	used, err := svc.SaveIconContent(samplePNG, "used.png")
	if err != nil {
		t.Fatalf("save used icon: %v", err)
	}
	orphanData := []byte{0x00, 0x00, 0x01, 0x00}
	orphan, err := svc.SaveIconContent(orphanData, "orphan.ico")
	if err != nil {
		t.Fatalf("save orphan icon: %v", err)
	}
	writeCacheFile(t, st.DataDir, "icons/favicon/aa/bb/cache.png", samplePNG)

	catID, err := svc.CreateCategory(service.CreateCategoryInput{Name: "开发", Icon: &used})
	if err != nil {
		t.Fatalf("create category: %v", err)
	}
	if _, err := svc.CreateLink(service.CreateLinkInput{
		CategoryID: catID,
		Title:      "GitHub",
		URL:        "https://github.com",
		IconPath:   &used,
	}); err != nil {
		t.Fatalf("create link: %v", err)
	}

	overview, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 100})
	if err != nil {
		t.Fatalf("list icons: %v", err)
	}
	if overview.Icons.Files != 2 || overview.Icons.Bytes != int64(len(samplePNG)+len(orphanData)) {
		t.Fatalf("icons summary = %+v", overview.Icons)
	}
	if overview.Icons.OrphanFiles != 1 || overview.Icons.OrphanBytes != int64(len(orphanData)) {
		t.Fatalf("orphan summary = %+v", overview.Icons)
	}
	if overview.FaviconCache.Files != 1 || overview.FaviconCache.OrphanFiles != 1 {
		t.Fatalf("cache summary = %+v", overview.FaviconCache)
	}

	byPath := make(map[string]service.IconFileDTO, len(overview.Items))
	for _, item := range overview.Items {
		byPath[item.Path] = item
	}
	usedItem := byPath[used]
	if len(usedItem.Refs) != 2 {
		t.Fatalf("used icon refs = %+v", usedItem.Refs)
	}
	if usedItem.URL != "/icons/"+filepath.ToSlash(strings.TrimPrefix(used, "icons/")) {
		t.Fatalf("used icon url = %q", usedItem.URL)
	}
	if len(byPath[orphan].Refs) != 0 {
		t.Fatalf("orphan icon should have no refs: %+v", byPath[orphan].Refs)
	}
}

func TestListIconsPaginationFilterAndSearch(t *testing.T) {
	svc, st := newTestService(t)

	used, err := svc.SaveIconContent(samplePNG, "used.png")
	if err != nil {
		t.Fatalf("save used icon: %v", err)
	}
	if _, err := svc.SaveIconContent([]byte{0x00, 0x00, 0x01, 0x00, 0x01}, "orphan1.ico"); err != nil {
		t.Fatalf("save orphan1: %v", err)
	}
	if _, err := svc.SaveIconContent([]byte{0x00, 0x00, 0x01, 0x00, 0x02}, "orphan2.ico"); err != nil {
		t.Fatalf("save orphan2: %v", err)
	}
	writeCacheFile(t, st.DataDir, "icons/favicon/aa/bb/cache.png", samplePNG)

	catID, err := svc.CreateCategory(service.CreateCategoryInput{Name: "开发", Icon: &used})
	if err != nil {
		t.Fatalf("create category: %v", err)
	}
	if _, err := svc.CreateLink(service.CreateLinkInput{
		CategoryID: catID,
		Title:      "GitHub",
		URL:        "https://github.com",
		IconPath:   &used,
	}); err != nil {
		t.Fatalf("create link: %v", err)
	}

	t.Run("分页", func(t *testing.T) {
		page1, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 2})
		if err != nil {
			t.Fatalf("page 1: %v", err)
		}
		if page1.Total != 4 || len(page1.Items) != 2 || page1.Page != 1 || page1.PageSize != 2 {
			t.Fatalf("page 1 overview = total=%d items=%d page=%d size=%d", page1.Total, len(page1.Items), page1.Page, page1.PageSize)
		}
		page2, err := svc.ListIcons(service.IconListQuery{Page: 2, PageSize: 2})
		if err != nil {
			t.Fatalf("page 2: %v", err)
		}
		if page2.Total != 4 || len(page2.Items) != 2 {
			t.Fatalf("page 2 overview = total=%d items=%d", page2.Total, len(page2.Items))
		}
		if page1.Items[0].Path == page2.Items[0].Path {
			t.Fatalf("pages should not overlap")
		}
	})

	t.Run("按类型筛选", func(t *testing.T) {
		icons, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 100, Kind: "icon"})
		if err != nil || icons.Total != 3 {
			t.Fatalf("icons only = total=%d err=%v", icons.Total, err)
		}
		favicons, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 100, Kind: "favicon"})
		if err != nil || favicons.Total != 1 {
			t.Fatalf("favicons only = total=%d err=%v", favicons.Total, err)
		}
	})

	t.Run("按引用状态筛选", func(t *testing.T) {
		referenced, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 100, Usage: "referenced"})
		if err != nil || referenced.Total != 1 || referenced.Items[0].Path != used {
			t.Fatalf("referenced = %+v err=%v", referenced.Items, err)
		}
		orphans, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 100, Usage: "orphan"})
		if err != nil || orphans.Total != 3 {
			t.Fatalf("orphans = total=%d err=%v", orphans.Total, err)
		}
	})

	t.Run("按引用名称搜索", func(t *testing.T) {
		result, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 100, Keyword: "GITHUB"})
		if err != nil || result.Total != 1 || result.Items[0].Path != used {
			t.Fatalf("search by ref name = %+v err=%v", result.Items, err)
		}
	})

	t.Run("统计不受筛选影响", func(t *testing.T) {
		filtered, err := svc.ListIcons(service.IconListQuery{Page: 1, PageSize: 1, Kind: "favicon"})
		if err != nil {
			t.Fatalf("filtered: %v", err)
		}
		if filtered.Icons.Files != 3 || filtered.FaviconCache.Files != 1 {
			t.Fatalf("summary should stay global: icons=%+v cache=%+v", filtered.Icons, filtered.FaviconCache)
		}
	})
}

func TestDeleteManagedIconGuardsReferencesAndRejectsTraversal(t *testing.T) {
	svc, st := newTestService(t)

	used, err := svc.SaveIconContent(samplePNG, "used.png")
	if err != nil {
		t.Fatalf("save used icon: %v", err)
	}
	if _, err := svc.CreateCategory(service.CreateCategoryInput{Name: "开发", Icon: &used}); err != nil {
		t.Fatalf("create category: %v", err)
	}

	if _, err := svc.DeleteManagedIcon(used); !errors.Is(err, service.ErrIconReferenced) {
		t.Fatalf("delete referenced icon err = %v, want ErrIconReferenced", err)
	}
	if _, err := svc.DeleteManagedIcon(filepath.FromSlash(used)); !errors.Is(err, service.ErrIconReferenced) {
		t.Fatalf("delete referenced icon with native separators err = %v, want ErrIconReferenced", err)
	}
	if _, err := os.Stat(filepath.Join(st.DataDir, filepath.FromSlash(used))); err != nil {
		t.Fatalf("referenced icon should remain: %v", err)
	}

	orphanData := []byte{0x00, 0x00, 0x01, 0x00}
	orphan, err := svc.SaveIconContent(orphanData, "orphan.ico")
	if err != nil {
		t.Fatalf("save orphan icon: %v", err)
	}
	size, err := svc.DeleteManagedIcon(orphan)
	if err != nil || size != int64(len(orphanData)) {
		t.Fatalf("delete orphan icon = %d, %v", size, err)
	}
	if _, err := os.Stat(filepath.Join(st.DataDir, filepath.FromSlash(orphan))); !os.IsNotExist(err) {
		t.Fatalf("orphan icon should be removed, stat err = %v", err)
	}

	if _, err := svc.DeleteManagedIcon("../icons/../nextnav.db"); !errors.Is(err, service.ErrInvalidIconPath) {
		t.Fatalf("traversal path err = %v, want ErrInvalidIconPath", err)
	}
	if _, err := svc.DeleteManagedIcon("icons/favicon/aa/bb/cache.txt"); !errors.Is(err, service.ErrInvalidIconPath) {
		t.Fatalf("unsupported extension err = %v, want ErrInvalidIconPath", err)
	}
}

func TestCleanupReturnsReclaimedBytes(t *testing.T) {
	svc, st := newTestService(t)

	orphan, err := svc.SaveIconContent([]byte{0x00, 0x00, 0x01, 0x00}, "orphan.ico")
	if err != nil {
		t.Fatalf("save orphan icon: %v", err)
	}
	cacheRel := "icons/favicon/aa/bb/cache.png"
	writeCacheFile(t, st.DataDir, cacheRel, samplePNG)

	removed, bytes, err := svc.ClearFaviconCache()
	if err != nil || removed != 1 || bytes != int64(len(samplePNG)) {
		t.Fatalf("clear cache = %d, %d, %v", removed, bytes, err)
	}
	if _, err := os.Stat(filepath.Join(st.DataDir, filepath.FromSlash(cacheRel))); !os.IsNotExist(err) {
		t.Fatalf("cache file should be removed, stat err = %v", err)
	}

	removed, bytes, err = svc.PurgeOrphanIcons()
	if err != nil || removed != 1 || bytes != 4 {
		t.Fatalf("purge icons = %d, %d, %v", removed, bytes, err)
	}
	if _, err := os.Stat(filepath.Join(st.DataDir, filepath.FromSlash(orphan))); !os.IsNotExist(err) {
		t.Fatalf("orphan icon should be purged, stat err = %v", err)
	}
}

func TestDetectImageTypeSupportedFormats(t *testing.T) {
	cases := []struct {
		name     string
		data     []byte
		filename string
		want     string
	}{
		{"png", []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}, "icon.bin", ".png"},
		{"jpeg", []byte{0xFF, 0xD8, 0xFF, 0xE0}, "icon.bin", ".jpg"},
		{"webp", []byte("RIFF\x00\x00\x00\x00WEBP"), "icon.bin", ".webp"},
		{"ico", []byte{0x00, 0x00, 0x01, 0x00}, "icon.bin", ".ico"},
		{"svg", []byte(`<svg xmlns="http://www.w3.org/2000/svg"></svg>`), "icon.bin", ".svg"},
		{"gif87a", []byte("GIF87a"), "icon.bin", ".gif"},
		{"gif89a", []byte("GIF89a"), "icon.bin", ".gif"},
		{"bmp", []byte("BM\x00\x00"), "icon.bin", ".bmp"},
		{"avif", []byte("\x00\x00\x00\x18ftypavif"), "icon.bin", ".avif"},
		{"avis", []byte("\x00\x00\x00\x18ftypavis"), "icon.bin", ".avif"},
		{"jpeg extension fallback", []byte("plain"), "icon.jpeg", ".jpg"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := service.DetectImageType(tc.data, tc.filename)
			if err != nil {
				t.Fatalf("detect %s: %v", tc.name, err)
			}
			if got != tc.want {
				t.Fatalf("detect %s = %q, want %q", tc.name, got, tc.want)
			}
		})
	}
	if _, err := service.DetectImageType([]byte("plain"), "icon.exe"); err == nil {
		t.Error("expected error for unsupported type")
	}
}
