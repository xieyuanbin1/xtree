package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"xtree/backend/internal/model"
)

var personColumnList = []string{
	"id", "canvas_id", "name", "avatar_url", "gender", "genealogy_name", "courtesy_name", "aliases",
	"birth_date", "birth_calendar", "birth_leap_month", "birth_date_approx", "birth_time",
	"death_date", "death_calendar", "death_leap_month", "death_date_approx", "death_time", "is_deceased",
	"address", "address_lat", "address_lng", "native_place", "birth_place", "death_place", "burial_place",
	"rank_in_family", "generation_name", "branch", "generation_number",
	"occupation", "education", "title", "achievements", "bio", "notes", "phone", "wechat", "email", "tags_json",
	"pos_x", "pos_y", "created_at", "updated_at",
}

const personColumns = `id, canvas_id, name, avatar_url, gender, genealogy_name, courtesy_name, aliases, birth_date, birth_calendar, birth_leap_month, birth_date_approx, birth_time, death_date, death_calendar, death_leap_month, death_date_approx, death_time, is_deceased, address, address_lat, address_lng, native_place, birth_place, death_place, burial_place, rank_in_family, generation_name, branch, generation_number, occupation, education, title, achievements, bio, notes, phone, wechat, email, tags_json, pos_x, pos_y, created_at, updated_at`

type rowScanner interface {
	Scan(dest ...any) error
}

func defaultBirthCalendar(calendar string) string {
	if calendar == "" {
		return "solar"
	}
	return calendar
}

func encodeTags(tags []string) string {
	if tags == nil {
		tags = []string{}
	}
	b, err := json.Marshal(tags)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func decodeTags(raw sql.NullString) []string {
	tags := []string{}
	if !raw.Valid || raw.String == "" {
		return tags
	}
	if err := json.Unmarshal([]byte(raw.String), &tags); err != nil || tags == nil {
		return []string{}
	}
	return tags
}

func scanPerson(sc rowScanner) (*model.Person, error) {
	var p model.Person
	var avatarURL, genealogyName, courtesyName, aliases sql.NullString
	var birthDate, birthTime, deathDate, deathTime, address, nativePlace sql.NullString
	var birthPlace, deathPlace, burialPlace, rankInFamily, generationName, branch sql.NullString
	var occupation, education, title, achievements, bio, notes, phone, wechat, email sql.NullString
	var tagsJSON sql.NullString
	var addressLat, addressLng sql.NullFloat64
	var generationNumber sql.NullInt64
	var isDeceased, birthLeapMonth, birthApprox, deathLeapMonth, deathApprox int
	err := sc.Scan(
		&p.ID, &p.CanvasID, &p.Name, &avatarURL, &p.Gender, &genealogyName, &courtesyName, &aliases,
		&birthDate, &p.BirthCalendar, &birthLeapMonth, &birthApprox, &birthTime,
		&deathDate, &p.DeathCalendar, &deathLeapMonth, &deathApprox, &deathTime, &isDeceased,
		&address, &addressLat, &addressLng, &nativePlace, &birthPlace, &deathPlace, &burialPlace,
		&rankInFamily, &generationName, &branch, &generationNumber,
		&occupation, &education, &title, &achievements, &bio, &notes, &phone, &wechat, &email, &tagsJSON,
		&p.X, &p.Y, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	p.AvatarURL = ptr(avatarURL)
	p.GenealogyName = ptr(genealogyName)
	p.CourtesyName = ptr(courtesyName)
	p.Aliases = ptr(aliases)
	p.BirthDate = ptr(birthDate)
	p.BirthCalendar = defaultBirthCalendar(p.BirthCalendar)
	p.BirthLeapMonth = birthLeapMonth != 0
	p.BirthDateApprox = birthApprox != 0
	p.BirthTime = ptr(birthTime)
	p.DeathDate = ptr(deathDate)
	p.DeathCalendar = defaultBirthCalendar(p.DeathCalendar)
	p.DeathLeapMonth = deathLeapMonth != 0
	p.DeathDateApprox = deathApprox != 0
	p.DeathTime = ptr(deathTime)
	p.IsDeceased = isDeceased != 0
	p.Address = ptr(address)
	p.AddressLat = ptrFloat(addressLat)
	p.AddressLng = ptrFloat(addressLng)
	p.NativePlace = ptr(nativePlace)
	p.BirthPlace = ptr(birthPlace)
	p.DeathPlace = ptr(deathPlace)
	p.BurialPlace = ptr(burialPlace)
	p.RankInFamily = ptr(rankInFamily)
	p.GenerationName = ptr(generationName)
	p.Branch = ptr(branch)
	p.GenerationNumber = ptrInt(generationNumber)
	p.Occupation = ptr(occupation)
	p.Education = ptr(education)
	p.Title = ptr(title)
	p.Achievements = ptr(achievements)
	p.Bio = ptr(bio)
	p.Notes = ptr(notes)
	p.Phone = ptr(phone)
	p.Wechat = ptr(wechat)
	p.Email = ptr(email)
	p.Tags = decodeTags(tagsJSON)
	return &p, nil
}

func personInsertArgs(p *model.Person) []any {
	return []any{
		p.ID, p.CanvasID, p.Name, nullStr(p.AvatarURL), p.Gender, nullStr(p.GenealogyName), nullStr(p.CourtesyName), nullStr(p.Aliases),
		nullStr(p.BirthDate), defaultBirthCalendar(p.BirthCalendar), boolToInt(p.BirthLeapMonth), boolToInt(p.BirthDateApprox), nullStr(p.BirthTime),
		nullStr(p.DeathDate), defaultBirthCalendar(p.DeathCalendar), boolToInt(p.DeathLeapMonth), boolToInt(p.DeathDateApprox), nullStr(p.DeathTime), boolToInt(p.IsDeceased),
		nullStr(p.Address), nullFloat(p.AddressLat), nullFloat(p.AddressLng), nullStr(p.NativePlace), nullStr(p.BirthPlace), nullStr(p.DeathPlace), nullStr(p.BurialPlace),
		nullStr(p.RankInFamily), nullStr(p.GenerationName), nullStr(p.Branch), nullInt(p.GenerationNumber),
		nullStr(p.Occupation), nullStr(p.Education), nullStr(p.Title), nullStr(p.Achievements), nullStr(p.Bio), nullStr(p.Notes), nullStr(p.Phone), nullStr(p.Wechat), nullStr(p.Email), encodeTags(p.Tags),
		p.X, p.Y, p.CreatedAt, p.UpdatedAt,
	}
}

func (s *Store) CreatePerson(ctx context.Context, p *model.Person) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO persons (`+personColumns+`) VALUES (`+placeholders(len(personColumnList))+`)`,
		personInsertArgs(p)...,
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
		`UPDATE persons SET name=?, avatar_url=?, gender=?, genealogy_name=?, courtesy_name=?, aliases=?,
		birth_date=?, birth_calendar=?, birth_leap_month=?, birth_date_approx=?, birth_time=?,
		death_date=?, death_calendar=?, death_leap_month=?, death_date_approx=?, death_time=?, is_deceased=?,
		address=?, address_lat=?, address_lng=?, native_place=?, birth_place=?, death_place=?, burial_place=?,
		rank_in_family=?, generation_name=?, branch=?, generation_number=?,
		occupation=?, education=?, title=?, achievements=?, bio=?, notes=?, phone=?, wechat=?, email=?, tags_json=?,
		updated_at=? WHERE canvas_id=? AND id=?`,
		p.Name, nullStr(p.AvatarURL), p.Gender, nullStr(p.GenealogyName), nullStr(p.CourtesyName), nullStr(p.Aliases),
		nullStr(p.BirthDate), defaultBirthCalendar(p.BirthCalendar), boolToInt(p.BirthLeapMonth), boolToInt(p.BirthDateApprox), nullStr(p.BirthTime),
		nullStr(p.DeathDate), defaultBirthCalendar(p.DeathCalendar), boolToInt(p.DeathLeapMonth), boolToInt(p.DeathDateApprox), nullStr(p.DeathTime), boolToInt(p.IsDeceased),
		nullStr(p.Address), nullFloat(p.AddressLat), nullFloat(p.AddressLng), nullStr(p.NativePlace), nullStr(p.BirthPlace), nullStr(p.DeathPlace), nullStr(p.BurialPlace),
		nullStr(p.RankInFamily), nullStr(p.GenerationName), nullStr(p.Branch), nullInt(p.GenerationNumber),
		nullStr(p.Occupation), nullStr(p.Education), nullStr(p.Title), nullStr(p.Achievements), nullStr(p.Bio), nullStr(p.Notes), nullStr(p.Phone), nullStr(p.Wechat), nullStr(p.Email), encodeTags(p.Tags),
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
