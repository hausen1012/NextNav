package store

import (
	"database/sql"
	_ "embed"
	"fmt"
	"os"
	"path/filepath"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed migrations/0001_init.sql
var initSchema string

// Store wraps the SQLite connection plus the data directory layout.
type Store struct {
	DB      *sql.DB
	DataDir string
}

// Open creates the data directory layout, opens (or creates) the database and
// applies the schema idempotently. The database lives in data/db, icons in data/icons.
func Open(dataDir string) (*Store, error) {
	if err := os.MkdirAll(filepath.Join(dataDir, "icons"), 0o755); err != nil {
		return nil, fmt.Errorf("create data dir: %w", err)
	}
	dbPath := filepath.Join(dataDir, "db", "nextnav.db")
	if err := os.MkdirAll(filepath.Dir(dbPath), 0o755); err != nil {
		return nil, fmt.Errorf("create db dir: %w", err)
	}
	if err := moveLegacyDB(dataDir, dbPath); err != nil {
		return nil, err
	}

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

	if _, err := db.Exec(initSchema); err != nil {
		return nil, fmt.Errorf("apply schema: %w", err)
	}
	if _, err := db.Exec(`UPDATE link SET last_status = 'dead' WHERE last_status = 'warn'`); err != nil {
		return nil, fmt.Errorf("migrate warn status: %w", err)
	}

	return &Store{DB: db, DataDir: dataDir}, nil
}

func (s *Store) Close() error { return s.DB.Close() }

// moveLegacyDB moves a database created before data/db existed into its new
// location, including the WAL sidecar files. It does nothing when the new
// database already exists; the caller guarantees the connection is not open yet.
func moveLegacyDB(dataDir, dbPath string) error {
	if _, err := os.Stat(dbPath); err == nil {
		return nil
	} else if !os.IsNotExist(err) {
		return fmt.Errorf("stat db: %w", err)
	}

	legacy := filepath.Join(dataDir, "nextnav.db")
	if _, err := os.Stat(legacy); err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return fmt.Errorf("stat legacy db: %w", err)
	}
	for _, suffix := range []string{"", "-wal", "-shm"} {
		from := legacy + suffix
		if _, err := os.Stat(from); err != nil {
			continue
		}
		if err := os.Rename(from, dbPath+suffix); err != nil {
			return fmt.Errorf("move legacy db %s: %w", from, err)
		}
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
