package store

import (
	"database/sql"
	"embed"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed migrations/*.sql
var migrationFS embed.FS

const migrationDir = "migrations"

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

	if err := applyMigrations(db); err != nil {
		return nil, err
	}

	return &Store{DB: db, DataDir: dataDir}, nil
}

func (s *Store) Close() error { return s.DB.Close() }

// migration 是 migrations 目录下按文件名数字前缀排序的单个变更脚本。
type migration struct {
	version int
	name    string
	sql     string
}

// loadMigrations 读取全部迁移脚本并按版本升序排列。
func loadMigrations() ([]migration, error) {
	entries, err := fs.ReadDir(migrationFS, migrationDir)
	if err != nil {
		return nil, fmt.Errorf("read migrations: %w", err)
	}
	list := make([]migration, 0, len(entries))
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".sql") {
			continue
		}
		version, err := migrationVersion(name)
		if err != nil {
			return nil, err
		}
		script, err := migrationFS.ReadFile(path.Join(migrationDir, name))
		if err != nil {
			return nil, fmt.Errorf("read migration %s: %w", name, err)
		}
		list = append(list, migration{version: version, name: name, sql: string(script)})
	}
	sort.Slice(list, func(i, j int) bool { return list[i].version < list[j].version })
	for i := 1; i < len(list); i++ {
		if list[i].version == list[i-1].version {
			return nil, fmt.Errorf("duplicate migration version %d: %s", list[i].version, list[i].name)
		}
	}
	return list, nil
}

// migrationVersion 从 0002_link_open_in_new_tab.sql 形式的文件名解析版本号。
func migrationVersion(name string) (int, error) {
	idx := strings.IndexByte(name, '_')
	if idx <= 0 {
		return 0, fmt.Errorf("invalid migration name %q", name)
	}
	version, err := strconv.Atoi(name[:idx])
	if err != nil || version <= 0 {
		return 0, fmt.Errorf("invalid migration version in %q", name)
	}
	return version, nil
}

// applyMigrations 依次执行版本号高于 PRAGMA user_version 的脚本。
func applyMigrations(db *sql.DB) error {
	migrations, err := loadMigrations()
	if err != nil {
		return err
	}
	var current int
	if err := db.QueryRow(`PRAGMA user_version`).Scan(&current); err != nil {
		return fmt.Errorf("read schema version: %w", err)
	}
	for _, m := range migrations {
		if m.version <= current {
			continue
		}
		if err := applyMigration(db, m); err != nil {
			return err
		}
	}
	return nil
}

// applyMigration 在事务内执行单个脚本并推进版本号。
// 列已存在时 SQLite 报 duplicate column name，说明该变更已由历史版本补齐，按已应用处理。
func applyMigration(db *sql.DB, m migration) error {
	tx, err := db.Begin()
	if err != nil {
		return fmt.Errorf("begin migration %s: %w", m.name, err)
	}
	defer tx.Rollback()

	if _, err := tx.Exec(m.sql); err != nil {
		if !strings.Contains(err.Error(), "duplicate column name") {
			return fmt.Errorf("apply migration %s: %w", m.name, err)
		}
	}
	if _, err := tx.Exec(fmt.Sprintf(`PRAGMA user_version = %d`, m.version)); err != nil {
		return fmt.Errorf("set schema version %d: %w", m.version, err)
	}
	return tx.Commit()
}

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
