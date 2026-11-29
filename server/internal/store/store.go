package store

import (
	"database/sql"
	"embed"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed all:migrations/*.sql
var migrationFS embed.FS

// Store wraps the SQLite connection plus the data directory layout.
type Store struct {
	DB      *sql.DB
	DataDir string
}

// Open creates the data directory, opens (or creates) the database, applies
// pending migrations and makes sure runtime secrets exist.
func Open(dataDir string) (*Store, error) {
	if err := os.MkdirAll(filepath.Join(dataDir, "icons"), 0o755); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}

	dbPath := filepath.Join(dataDir, "nextnav.db")
	dsn := "file:" + filepath.ToSlash(dbPath) +
		"?_pragma=foreign_keys(1)" +
		"&_pragma=journal_mode(WAL)" +
		"&_pragma=busy_timeout(5000)" +
		"&_pragma=synchronous(NORMAL)"

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}
	// Enable concurrent reads with WAL mode; busy_timeout(5000) handles serialized writers gracefully.
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(0)

	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("ping sqlite: %w", err)
	}

	s := &Store{DB: db, DataDir: dataDir}
	if err := s.migrate(); err != nil {
		return nil, err
	}
	if err := migrateIconLayout(dataDir); err != nil {
		return nil, fmt.Errorf("migrate icon layout: %w", err)
	}
	return s, nil
}

// migrateIconLayout 把旧的 icons/ 根哈希目录与 favicon-cache/ 合并到
// icons/asset/ 和 icons/favicon/。两步操作均可重复执行。
func migrateIconLayout(dataDir string) error {
	iconsDir := filepath.Join(dataDir, "icons")
	entries, err := os.ReadDir(iconsDir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}

	assetDir := filepath.Join(iconsDir, "asset")
	needsAsset := false
	for _, e := range entries {
		if e.Name() != "asset" && e.Name() != "favicon" {
			needsAsset = true
			break
		}
	}
	if needsAsset {
		if err := os.MkdirAll(assetDir, 0o755); err != nil {
			return err
		}
		for _, e := range entries {
			if e.Name() == "asset" || e.Name() == "favicon" {
				continue
			}
			if err := os.Rename(filepath.Join(iconsDir, e.Name()), filepath.Join(assetDir, e.Name())); err != nil {
				return fmt.Errorf("move icon entry %s: %w", e.Name(), err)
			}
		}
	}

	oldCache := filepath.Join(dataDir, "favicon-cache")
	if _, err := os.Stat(oldCache); err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	faviconDir := filepath.Join(iconsDir, "favicon")
	if err := os.MkdirAll(faviconDir, 0o755); err != nil {
		return err
	}
	cacheEntries, err := os.ReadDir(oldCache)
	if err != nil {
		return err
	}
	for _, e := range cacheEntries {
		if err := os.Rename(filepath.Join(oldCache, e.Name()), filepath.Join(faviconDir, e.Name())); err != nil {
			return fmt.Errorf("move favicon cache %s: %w", e.Name(), err)
		}
	}
	return os.Remove(oldCache)
}

func (s *Store) Close() error { return s.DB.Close() }

func (s *Store) migrate() error {
	var current int
	if err := s.DB.QueryRow("PRAGMA user_version").Scan(&current); err != nil {
		return fmt.Errorf("read user_version: %w", err)
	}

	entries, err := fs.ReadDir(migrationFS, "migrations")
	if err != nil {
		return fmt.Errorf("read migrations: %w", err)
	}

	var names []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".sql") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)

	for _, name := range names {
		prefix := strings.SplitN(name, "_", 2)[0]
		version, err := strconv.Atoi(prefix)
		if err != nil {
			return fmt.Errorf("bad migration filename %q", name)
		}
		if version <= current {
			continue
		}

		body, err := migrationFS.ReadFile("migrations/" + name)
		if err != nil {
			return fmt.Errorf("read migration %s: %w", name, err)
		}

		tx, err := s.DB.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(string(body)); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("apply migration %s: %w", name, err)
		}
		if _, err := tx.Exec(fmt.Sprintf("PRAGMA user_version = %d", version)); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("set user_version: %w", err)
		}
		if err := tx.Commit(); err != nil {
			return err
		}
		current = version
	}
	return nil
}

// DeleteSetting removes a setting key.
func (s *Store) DeleteSetting(key string) error {
	_, err := s.DB.Exec(`DELETE FROM setting WHERE key = ?`, key)
	return err
}

// GetSetting returns the stored value or def when the key is absent.
func (s *Store) GetSetting(key, def string) string {
	var v string
	if err := s.DB.QueryRow(`SELECT value FROM setting WHERE key = ?`, key).Scan(&v); err != nil {
		return def
	}
	return v
}

// SetSetting upserts a setting row.
func (s *Store) SetSetting(key, value string) error {
	_, err := s.DB.Exec(
		`INSERT INTO setting(key, value, updated_at) VALUES(?, ?, ?)
		 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
		key, value, time.Now().UnixMilli(),
	)
	return err
}

// SetSettings upserts multiple settings atomically.
func (s *Store) SetSettings(values map[string]string) error {
	if len(values) == 0 {
		return nil
	}
	tx, err := s.DB.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	now := time.Now().UnixMilli()
	for key, value := range values {
		if _, err := tx.Exec(
			`INSERT INTO setting(key, value, updated_at) VALUES(?, ?, ?)
			 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
			key, value, now,
		); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// AdminCount reports how many administrator rows exist (0 or 1).
func (s *Store) AdminCount() (int, error) {
	var n int
	err := s.DB.QueryRow(`SELECT COUNT(*) FROM admin`).Scan(&n)
	return n, err
}
