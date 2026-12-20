package store

import (
	"context"
	"database/sql"
	"errors"

	"xtree/backend/internal/model"
)

const personColumns = `id, canvas_id, name, avatar_url, gender, birth_date, birth_calendar, birth_leap_month, death_date, is_deceased, address, occupation, pos_x, pos_y, created_at, updated_at`

type rowScanner interface {
	Scan(dest ...any) error
}

func defaultBirthCalendar(calendar string) string {
	if calendar == "" {
		return "solar"
	}
	return calendar
}

func scanPerson(sc rowScanner) (*model.Person, error) {
	var p model.Person
	var avatarURL, birthDate, deathDate, address, occupation sql.NullString
	var isDeceased, birthLeapMonth int
	err := sc.Scan(
		&p.ID, &p.CanvasID, &p.Name, &avatarURL, &p.Gender, &birthDate, &p.BirthCalendar, &birthLeapMonth, &deathDate,
		&isDeceased, &address, &occupation, &p.X, &p.Y, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	p.AvatarURL = ptr(avatarURL)
	p.BirthDate = ptr(birthDate)
	p.BirthLeapMonth = birthLeapMonth != 0
	p.DeathDate = ptr(deathDate)
	p.IsDeceased = isDeceased != 0
	p.Address = ptr(address)
	p.Occupation = ptr(occupation)
	return &p, nil
}

func (s *Store) CreatePerson(ctx context.Context, p *model.Person) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO persons (`+personColumns+`) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		p.ID, p.CanvasID, p.Name, nullStr(p.AvatarURL), p.Gender, nullStr(p.BirthDate),
		defaultBirthCalendar(p.BirthCalendar), boolToInt(p.BirthLeapMonth),
		nullStr(p.DeathDate), boolToInt(p.IsDeceased), nullStr(p.Address), nullStr(p.Occupation),
		p.X, p.Y, p.CreatedAt, p.UpdatedAt,
	)
	return err
}

func (s *Store) GetPerson(ctx context.Context, canvasID, id string) (*model.Person, error) {
	row := s.db.QueryRowContext(ctx, `SELECT `+personColumns+` FROM persons WHERE canvas_id = ? AND id = ?`, canvasID, id)
	p, err := scanPerson(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return p, nil
}

func (s *Store) ListPersons(ctx context.Context, canvasID string) ([]model.Person, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+personColumns+` FROM persons WHERE canvas_id = ? ORDER BY created_at ASC, id ASC`, canvasID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	persons := []model.Person{}
	for rows.Next() {
		p, err := scanPerson(rows)
		if err != nil {
			return nil, err
		}
		persons = append(persons, *p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return persons, nil
}

func (s *Store) UpdatePerson(ctx context.Context, p *model.Person) error {
	res, err := s.db.ExecContext(ctx,
		`UPDATE persons SET name=?, avatar_url=?, gender=?, birth_date=?, birth_calendar=?, birth_leap_month=?, death_date=?, is_deceased=?, address=?, occupation=?, updated_at=? WHERE canvas_id=? AND id=?`,
		p.Name, nullStr(p.AvatarURL), p.Gender, nullStr(p.BirthDate),
		defaultBirthCalendar(p.BirthCalendar), boolToInt(p.BirthLeapMonth),
		nullStr(p.DeathDate), boolToInt(p.IsDeceased), nullStr(p.Address), nullStr(p.Occupation),
		p.UpdatedAt, p.CanvasID, p.ID,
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

func (s *Store) UpdatePersonPosition(ctx context.Context, canvasID, id string, x, y float64, updatedAt string) (*model.Person, error) {
	res, err := s.db.ExecContext(ctx,
		`UPDATE persons SET pos_x=?, pos_y=?, updated_at=? WHERE canvas_id=? AND id=?`,
		x, y, updatedAt, canvasID, id,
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
	return s.GetPerson(ctx, canvasID, id)
}

func (s *Store) DeletePerson(ctx context.Context, canvasID, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM persons WHERE canvas_id=? AND id=?`, canvasID, id)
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
