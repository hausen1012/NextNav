package store

// IconReference describes a database row that points at an icon file.
// Kind is one of: link, category, logo.
type IconReference struct {
	Kind string
	ID   int64
	Name string
}

// ListIconReferences groups every icon_path reference by its stored path.
func (s *Store) ListIconReferences() (map[string][]IconReference, error) {
	out := make(map[string][]IconReference)

	rows, err := s.DB.Query(`SELECT icon_path, id, title FROM link WHERE icon_path IS NOT NULL AND icon_path <> ''`)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var path, name string
		var id int64
		if err := rows.Scan(&path, &id, &name); err != nil {
			_ = rows.Close()
			return nil, err
		}
		out[path] = append(out[path], IconReference{Kind: "link", ID: id, Name: name})
	}
	if err := rows.Err(); err != nil {
		_ = rows.Close()
		return nil, err
	}
	_ = rows.Close()

	rows, err = s.DB.Query(`SELECT icon_path, id, name FROM category WHERE icon_path IS NOT NULL AND icon_path <> ''`)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var path, name string
		var id int64
		if err := rows.Scan(&path, &id, &name); err != nil {
			_ = rows.Close()
			return nil, err
		}
		out[path] = append(out[path], IconReference{Kind: "category", ID: id, Name: name})
	}
	if err := rows.Err(); err != nil {
		_ = rows.Close()
		return nil, err
	}
	_ = rows.Close()

	rows, err = s.DB.Query(`SELECT value FROM setting WHERE key = 'site.logo_path' AND value <> ''`)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var path string
		if err := rows.Scan(&path); err != nil {
			_ = rows.Close()
			return nil, err
		}
		out[path] = append(out[path], IconReference{Kind: "logo", Name: "站点 Logo"})
	}
	if err := rows.Err(); err != nil {
		_ = rows.Close()
		return nil, err
	}
	_ = rows.Close()

	return out, nil
}
