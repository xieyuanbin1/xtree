package store

import (
	"context"
	"database/sql"
	"errors"

	"xtree/backend/internal/model"
)

const personColumns = `id, name, avatar_url, gender, birth_date, death_date, is_deceased, address, occupation, pos_x, pos_y, created_at, updated_at`

type rowScanner interface {
	Scan(dest ...any) error
}

func scanPerson(sc rowScanner) (*model.Person, error) {
	var p model.Person
	var avatarURL, birthDate, deathDate, address, occupation sql.NullString
	var isDeceased int
	err := sc.Scan(
		&p.ID, &p.Name, &avatarURL, &p.Gender, &birthDate, &deathDate,
		&isDeceased, &address, &occupation, &p.X, &p.Y, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	p.AvatarURL = ptr(avatarURL)
	p.BirthDate = ptr(birthDate)
	p.DeathDate = ptr(deathDate)
	p.IsDeceased = isDeceased != 0
	p.Address = ptr(address)
	p.Occupation = ptr(occupation)
	return &p, nil
}

func (s *Store) CreatePerson(ctx context.Context, p *model.Person) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO persons (`+personColumns+`) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		p.ID, p.Name, nullStr(p.AvatarURL), p.Gender, nullStr(p.BirthDate), nullStr(p.DeathDate),
		boolToInt(p.IsDeceased), nullStr(p.Address), nullStr(p.Occupation), p.X, p.Y, p.CreatedAt, p.UpdatedAt,
	)
	return err
}

func (s *Store) GetPerson(ctx context.Context, id string) (*model.Person, error) {
	row := s.db.QueryRowContext(ctx, `SELECT `+personColumns+` FROM persons WHERE id = ?`, id)
	p, err := scanPerson(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return p, nil
}

func (s *Store) ListPersons(ctx context.Context) ([]model.Person, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+personColumns+` FROM persons ORDER BY created_at ASC, id ASC`)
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
		`UPDATE persons SET name=?, avatar_url=?, gender=?, birth_date=?, death_date=?, is_deceased=?, address=?, occupation=?, updated_at=? WHERE id=?`,
		p.Name, nullStr(p.AvatarURL), p.Gender, nullStr(p.BirthDate), nullStr(p.DeathDate),
		boolToInt(p.IsDeceased), nullStr(p.Address), nullStr(p.Occupation), p.UpdatedAt, p.ID,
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

func (s *Store) UpdatePersonPosition(ctx context.Context, id string, x, y float64, updatedAt string) (*model.Person, error) {
	res, err := s.db.ExecContext(ctx,
		`UPDATE persons SET pos_x=?, pos_y=?, updated_at=? WHERE id=?`,
		x, y, updatedAt, id,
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
	return s.GetPerson(ctx, id)
}

func (s *Store) DeletePerson(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM persons WHERE id=?`, id)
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
