-- 0009: move latest health check details into link and drop link_check.
ALTER TABLE link ADD COLUMN http_status INTEGER;
ALTER TABLE link ADD COLUMN latency_ms INTEGER;
ALTER TABLE link ADD COLUMN error_type TEXT CHECK (error_type IN
  ('dns', 'timeout', 'tls', 'http', 'refused', 'redirect', 'other'));

UPDATE link
SET http_status = (
      SELECT lc.http_status FROM link_check lc
      WHERE lc.link_id = link.id ORDER BY lc.checked_at DESC, lc.id DESC LIMIT 1
    ),
    latency_ms = (
      SELECT lc.latency_ms FROM link_check lc
      WHERE lc.link_id = link.id ORDER BY lc.checked_at DESC, lc.id DESC LIMIT 1
    ),
    error_type = (
      SELECT lc.error_type FROM link_check lc
      WHERE lc.link_id = link.id ORDER BY lc.checked_at DESC, lc.id DESC LIMIT 1
    );

DROP TABLE link_check;
