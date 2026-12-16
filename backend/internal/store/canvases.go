package store

import (
	"context"
	"database/sql"
	"errors"

	"xtree/backend/internal/model"
)

const canvasColumns = `id, name, created_at, updated_at`

func scanCanvas(sc rowScanner) (*model.Canvas, error) {
	var c model.Canvas
	if err := sc.Scan(&c.ID, &c.Name, &c.CreatedAt, &c.UpdatedAt); err != nil {
		return nil, err
	}
	return &c, nil
}

func (s *Store) CreateCanvas(ctx context.Context, c *model.Canvas) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO canvases (`+canvasColumns+`) VALUES (?,?,?,?)`,
		c.ID, c.Name, c.CreatedAt, c.UpdatedAt,
	)
	return err
}

func (s *Store) GetCanvas(ctx context.Context, id string) (*model.Canvas, error) {
	row := s.db.QueryRowContext(ctx, `SELECT `+canvasColumns+` FROM canvases WHERE id = ?`, id)
	c, err := scanCanvas(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return c, nil
}

func (s *Store) ListCanvases(ctx context.Context) ([]model.Canvas, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+canvasColumns+` FROM canvases ORDER BY created_at ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	canvases := []model.Canvas{}
	for rows.Next() {
		c, err := scanCanvas(rows)
		if err != nil {
			return nil, err
		}
		canvases = append(canvases, *c)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return canvases, nil
}

func (s *Store) UpdateCanvasName(ctx context.Context, id, name, updatedAt string) (*model.Canvas, error) {
	res, err := s.db.ExecContext(ctx,
		`UPDATE canvases SET name = ?, updated_at = ? WHERE id = ?`,
		name, updatedAt, id,
	)
	if err != nil {
		return nil, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, ErrNotFound
	}
	return s.GetCanvas(ctx, id)
}

func (s *Store) DeleteCanvas(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM canvases WHERE id = ?`, id)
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
