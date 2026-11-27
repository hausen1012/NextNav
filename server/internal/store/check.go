package store

import (
	"database/sql"
	"time"
)

type CheckItem struct {
	LinkID       int64   `json:"linkId"`
	Title        string  `json:"title"`
	URL          string  `json:"url"`
	CategoryName string  `json:"categoryName"`
	Status       string  `json:"status"`
	HTTPStatus   *int    `json:"httpStatus"`
	LatencyMs    *int64  `json:"latencyMs"`
	ErrorType    *string `json:"errorType"`
	CheckedAt    int64   `json:"checkedAt"`
}

// RecordLinkCheck overwrites the latest health check result on the link.
func (s *Store) RecordLinkCheck(linkID int64, httpStatus *int, latencyMs *int64, errorType *string, status string) error {
	now := time.Now().UnixMilli()
	res, err := s.DB.Exec(
		`UPDATE link SET last_status = ?, last_checked_at = ?, http_status = ?, latency_ms = ?, error_type = ?
		 WHERE id = ?`,
		status, now, httpStatus, latencyMs, nullableString(errorType), linkID,
	)
	if err != nil {
		return err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return ErrNotFound
	}
	return nil
}

// ListChecks lists link health check records with category details and filters.
func (s *Store) ListChecks(status string, categoryID *int64, page, pageSize int) ([]CheckItem, int, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 50
	}
	offset := (page - 1) * pageSize

	baseWhere := `WHERE 1=1`
	args := []any{}

	if status != "" && status != "all" {
		baseWhere += ` AND l.last_status = ?`
		args = append(args, status)
	}
	if categoryID != nil && *categoryID > 0 {
		baseWhere += ` AND l.category_id = ?`
		args = append(args, *categoryID)
	}

	// Count total
	countQuery := `SELECT COUNT(*) FROM link l ` + baseWhere
	var total int
	if err := s.DB.QueryRow(countQuery, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	// Query paginated items
	dataQuery := `
		SELECT l.id, l.title, l.url, c.name, l.last_status,
		       l.http_status, l.latency_ms, l.error_type, COALESCE(l.last_checked_at, 0)
		FROM link l
		JOIN category c ON l.category_id = c.id
		` + baseWhere + `
		ORDER BY
			CASE l.last_status
				WHEN 'dead' THEN 1
				WHEN 'warn' THEN 2
				WHEN 'unknown' THEN 3
				ELSE 4
			END ASC,
			l.last_checked_at DESC,
			l.id ASC
		LIMIT ? OFFSET ?
	`
	queryArgs := append(args, pageSize, offset)

	rows, err := s.DB.Query(dataQuery, queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var items []CheckItem
	for rows.Next() {
		var item CheckItem
		var httpStatus sql.NullInt64
		var latencyMs sql.NullInt64
		var errorType sql.NullString
		var checkedAt int64

		if err := rows.Scan(
			&item.LinkID,
			&item.Title,
			&item.URL,
			&item.CategoryName,
			&item.Status,
			&httpStatus,
			&latencyMs,
			&errorType,
			&checkedAt,
		); err != nil {
			return nil, 0, err
		}

		if httpStatus.Valid {
			v := int(httpStatus.Int64)
			item.HTTPStatus = &v
		}
		if latencyMs.Valid {
			v := latencyMs.Int64
			item.LatencyMs = &v
		}
		if errorType.Valid && errorType.String != "" {
			v := errorType.String
			item.ErrorType = &v
		}
		item.CheckedAt = checkedAt
		items = append(items, item)
	}

	if items == nil {
		items = []CheckItem{}
	}
	return items, total, rows.Err()
}
