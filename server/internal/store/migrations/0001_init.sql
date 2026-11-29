-- NextNav schema.
-- Authoritative field documentation lives in docs-site/data-model.md.

CREATE TABLE IF NOT EXISTS setting (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  username      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS category (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  icon_path   TEXT,
  parent_id   INTEGER REFERENCES category(id) ON DELETE CASCADE,
  sort        INTEGER NOT NULL DEFAULT 10,
  is_private  INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0, 1)),
  description TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_category_parent_sort ON category(parent_id, sort);

CREATE TABLE IF NOT EXISTS link (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id     INTEGER NOT NULL REFERENCES category(id) ON DELETE CASCADE,
  title           TEXT    NOT NULL,
  url             TEXT    NOT NULL,
  backup_url      TEXT,
  description     TEXT,
  icon_path       TEXT,
  icon_source     TEXT CHECK (icon_source IN ('upload', 'fetched', 'placeholder')),
  icon_url        TEXT,
  sort            INTEGER NOT NULL DEFAULT 10,
  is_private      INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0, 1)),
  last_status     TEXT    NOT NULL DEFAULT 'unknown'
                          CHECK (last_status IN ('ok', 'warn', 'dead', 'unknown')),
  last_checked_at INTEGER,
  http_status     INTEGER,
  latency_ms      INTEGER,
  error_type      TEXT CHECK (error_type IN
                    ('dns', 'timeout', 'tls', 'http', 'refused', 'redirect', 'other')),
  host            TEXT    NOT NULL,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_link_category_sort ON link(category_id, sort);
CREATE INDEX IF NOT EXISTS idx_link_status        ON link(last_status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_link_category_url ON link(category_id, url);
