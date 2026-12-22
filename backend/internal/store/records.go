package store

import (
	"context"
	"database/sql"
	"errors"

	"xtree/backend/internal/model"
)

const eventColumns = `id, canvas_id, person_id, type, title, event_date, location, description, created_at, updated_at`

func scanEvent(sc rowScanner) (*model.PersonEvent, error) {
	var e model.PersonEvent
	var eventDate, location, description sql.NullString
	err := sc.Scan(&e.ID, &e.CanvasID, &e.PersonID, &e.Type, &e.Title, &eventDate, &location, &description, &e.CreatedAt, &e.UpdatedAt)
	if err != nil {
		return nil, err
	}
	e.EventDate = ptr(eventDate)
	e.Location = ptr(location)
	e.Description = ptr(description)
	return &e, nil
}

func (s *Store) CreateEvent(ctx context.Context, e *model.PersonEvent) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO person_events (`+eventColumns+`) VALUES (?,?,?,?,?,?,?,?,?,?)`,
		e.ID, e.CanvasID, e.PersonID, e.Type, e.Title, nullStr(e.EventDate), nullStr(e.Location), nullStr(e.Description), e.CreatedAt, e.UpdatedAt,
	)
	return err
}

func (s *Store) GetEvent(ctx context.Context, canvasID, id string) (*model.PersonEvent, error) {
	row := s.db.QueryRowContext(ctx, `SELECT `+eventColumns+` FROM person_events WHERE canvas_id=? AND id=?`, canvasID, id)
	e, err := scanEvent(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return e, nil
}

func (s *Store) ListEvents(ctx context.Context, canvasID string) ([]model.PersonEvent, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+eventColumns+` FROM person_events WHERE canvas_id=? ORDER BY CASE WHEN event_date IS NULL OR event_date='' THEN 1 ELSE 0 END, event_date ASC, created_at ASC, id ASC`, canvasID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	events := []model.PersonEvent{}
	for rows.Next() {
		e, err := scanEvent(rows)
		if err != nil {
			return nil, err
		}
		events = append(events, *e)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return events, nil
}

func (s *Store) UpdateEvent(ctx context.Context, e *model.PersonEvent) error {
	res, err := s.db.ExecContext(ctx,
		`UPDATE person_events SET type=?, title=?, event_date=?, location=?, description=?, updated_at=? WHERE canvas_id=? AND id=?`,
		e.Type, e.Title, nullStr(e.EventDate), nullStr(e.Location), nullStr(e.Description), e.UpdatedAt, e.CanvasID, e.ID,
	)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) DeleteEvent(ctx context.Context, canvasID, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM person_events WHERE canvas_id=? AND id=?`, canvasID, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

const sourceColumns = `id, canvas_id, person_id, source_type, title, provider, reliability, description, created_at, updated_at`

func scanSource(sc rowScanner) (*model.PersonSource, error) {
	var s model.PersonSource
	var provider, description sql.NullString
	err := sc.Scan(&s.ID, &s.CanvasID, &s.PersonID, &s.SourceType, &s.Title, &provider, &s.Reliability, &description, &s.CreatedAt, &s.UpdatedAt)
	if err != nil {
		return nil, err
	}
	s.Provider = ptr(provider)
	s.Description = ptr(description)
	return &s, nil
}

func (s *Store) CreateSource(ctx context.Context, src *model.PersonSource) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO person_sources (`+sourceColumns+`) VALUES (?,?,?,?,?,?,?,?,?,?)`,
		src.ID, src.CanvasID, src.PersonID, src.SourceType, src.Title, nullStr(src.Provider), src.Reliability, nullStr(src.Description), src.CreatedAt, src.UpdatedAt,
	)
	return err
}

func (s *Store) GetSource(ctx context.Context, canvasID, id string) (*model.PersonSource, error) {
	row := s.db.QueryRowContext(ctx, `SELECT `+sourceColumns+` FROM person_sources WHERE canvas_id=? AND id=?`, canvasID, id)
	src, err := scanSource(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return src, nil
}

func (s *Store) ListSources(ctx context.Context, canvasID string) ([]model.PersonSource, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+sourceColumns+` FROM person_sources WHERE canvas_id=? ORDER BY created_at ASC, id ASC`, canvasID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	sources := []model.PersonSource{}
	for rows.Next() {
		src, err := scanSource(rows)
		if err != nil {
			return nil, err
		}
		sources = append(sources, *src)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return sources, nil
}

func (s *Store) UpdateSource(ctx context.Context, src *model.PersonSource) error {
	res, err := s.db.ExecContext(ctx,
		`UPDATE person_sources SET source_type=?, title=?, provider=?, reliability=?, description=?, updated_at=? WHERE canvas_id=? AND id=?`,
		src.SourceType, src.Title, nullStr(src.Provider), src.Reliability, nullStr(src.Description), src.UpdatedAt, src.CanvasID, src.ID,
	)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) DeleteSource(ctx context.Context, canvasID, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM person_sources WHERE canvas_id=? AND id=?`, canvasID, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

const mediaColumns = `id, canvas_id, person_id, media_type, title, url, file_name, mime_type, size_bytes, created_at, updated_at`

func scanMedia(sc rowScanner) (*model.PersonMedia, error) {
	var m model.PersonMedia
	var title, fileName, mimeType sql.NullString
	err := sc.Scan(&m.ID, &m.CanvasID, &m.PersonID, &m.MediaType, &title, &m.URL, &fileName, &mimeType, &m.SizeBytes, &m.CreatedAt, &m.UpdatedAt)
	if err != nil {
		return nil, err
	}
	m.Title = ptr(title)
	m.FileName = ptr(fileName)
	m.MimeType = ptr(mimeType)
	return &m, nil
}

func (s *Store) CreateMedia(ctx context.Context, m *model.PersonMedia) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO person_media (`+mediaColumns+`) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
		m.ID, m.CanvasID, m.PersonID, m.MediaType, nullStr(m.Title), m.URL, nullStr(m.FileName), nullStr(m.MimeType), m.SizeBytes, m.CreatedAt, m.UpdatedAt,
	)
	return err
}

func (s *Store) GetMedia(ctx context.Context, canvasID, id string) (*model.PersonMedia, error) {
	row := s.db.QueryRowContext(ctx, `SELECT `+mediaColumns+` FROM person_media WHERE canvas_id=? AND id=?`, canvasID, id)
	m, err := scanMedia(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return m, nil
}

func (s *Store) ListMedia(ctx context.Context, canvasID string) ([]model.PersonMedia, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+mediaColumns+` FROM person_media WHERE canvas_id=? ORDER BY created_at ASC, id ASC`, canvasID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []model.PersonMedia{}
	for rows.Next() {
		m, err := scanMedia(rows)
		if err != nil {
			return nil, err
		}
		list = append(list, *m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return list, nil
}

func (s *Store) UpdateMedia(ctx context.Context, m *model.PersonMedia) error {
	res, err := s.db.ExecContext(ctx,
		`UPDATE person_media SET title=?, updated_at=? WHERE canvas_id=? AND id=?`,
		nullStr(m.Title), m.UpdatedAt, m.CanvasID, m.ID,
	)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) DeleteMedia(ctx context.Context, canvasID, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM person_media WHERE canvas_id=? AND id=?`, canvasID, id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

// IsUploadURLReferenced 判断上传文件 URL 是否仍被任一人物的头像或附件记录引用。
func (s *Store) IsUploadURLReferenced(ctx context.Context, url string) (bool, error) {
	var count int
	err := s.db.QueryRowContext(ctx,
		`SELECT (SELECT COUNT(*) FROM persons WHERE avatar_url = ?) + (SELECT COUNT(*) FROM person_media WHERE url = ?)`,
		url, url,
	).Scan(&count)
	if err != nil {
		return false, err
	}
	return count > 0, nil
}
