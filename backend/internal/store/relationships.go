package store

import (
	"context"
	"database/sql"
	"errors"

	"xtree/backend/internal/model"
)

const relationshipColumns = `id, canvas_id, type, from_person_id, to_person_id, is_divorced, marriage_date, divorce_date, parent_type, parent_role, child_order, spouse_order, created_at, updated_at`

func scanRelationship(sc rowScanner) (*model.Relationship, error) {
	var r model.Relationship
	var isDivorced int
	var marriageDate, divorceDate, parentType, parentRole sql.NullString
	var childOrder, spouseOrder sql.NullInt64
	err := sc.Scan(
		&r.ID, &r.CanvasID, &r.Type, &r.FromPersonID, &r.ToPersonID, &isDivorced,
		&marriageDate, &divorceDate, &parentType, &parentRole, &childOrder, &spouseOrder, &r.CreatedAt, &r.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	r.IsDivorced = isDivorced != 0
	r.MarriageDate = ptr(marriageDate)
	r.DivorceDate = ptr(divorceDate)
	r.ParentType = ptr(parentType)
	r.ParentRole = ptr(parentRole)
	r.ChildOrder = ptrInt(childOrder)
	r.SpouseOrder = ptrInt(spouseOrder)
	return &r, nil
}

func (s *Store) CreateRelationship(ctx context.Context, r *model.Relationship) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO relationships (`+relationshipColumns+`) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		r.ID, r.CanvasID, r.Type, r.FromPersonID, r.ToPersonID, boolToInt(r.IsDivorced),
		nullStr(r.MarriageDate), nullStr(r.DivorceDate), nullStr(r.ParentType), nullStr(r.ParentRole),
		nullInt(r.ChildOrder), nullInt(r.SpouseOrder), r.CreatedAt, r.UpdatedAt,
	)
	return err
}

func (s *Store) GetRelationship(ctx context.Context, canvasID, id string) (*model.Relationship, error) {
	row := s.db.QueryRowContext(ctx,
		`SELECT `+relationshipColumns+` FROM relationships WHERE canvas_id = ? AND id = ?`, canvasID, id)
	r, err := scanRelationship(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return r, nil
}

func (s *Store) ListRelationships(ctx context.Context, canvasID string) ([]model.Relationship, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+relationshipColumns+` FROM relationships WHERE canvas_id = ? ORDER BY created_at ASC, id ASC`, canvasID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	rels := []model.Relationship{}
	for rows.Next() {
		r, err := scanRelationship(rows)
		if err != nil {
			return nil, err
		}
		rels = append(rels, *r)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return rels, nil
}

func (s *Store) UpdateRelationship(ctx context.Context, r *model.Relationship) error {
	res, err := s.db.ExecContext(ctx,
		`UPDATE relationships SET is_divorced=?, marriage_date=?, divorce_date=?, parent_type=?, parent_role=?, child_order=?, spouse_order=?, updated_at=? WHERE canvas_id=? AND id=?`,
		boolToInt(r.IsDivorced), nullStr(r.MarriageDate), nullStr(r.DivorceDate),
		nullStr(r.ParentType), nullStr(r.ParentRole), nullInt(r.ChildOrder), nullInt(r.SpouseOrder), r.UpdatedAt, r.CanvasID, r.ID,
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

func (s *Store) DeleteRelationship(ctx context.Context, canvasID, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM relationships WHERE canvas_id=? AND id=?`, canvasID, id)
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

func (s *Store) FindRelationshipBetweenPair(ctx context.Context, canvasID, a, b string) (*model.Relationship, error) {
	row := s.db.QueryRowContext(ctx,
		`SELECT `+relationshipColumns+` FROM relationships WHERE canvas_id = ? AND ((from_person_id=? AND to_person_id=?) OR (from_person_id=? AND to_person_id=?)) LIMIT 1`,
		canvasID, a, b, b, a,
	)
	r, err := scanRelationship(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return r, nil
}
