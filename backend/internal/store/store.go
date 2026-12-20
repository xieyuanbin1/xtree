package store

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/google/uuid"
	_ "modernc.org/sqlite"
)

var ErrNotFound = errors.New("not found")

const defaultCanvasName = "我的画布"

type Store struct {
	db *sql.DB
}

func Open(path string) (*Store, error) {
	if dir := filepath.Dir(path); dir != "." && dir != "" {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, err
		}
	}
	dsn := fmt.Sprintf("file:%s?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)", path)
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	legacy, err := needsMigration(db)
	if err != nil {
		_ = db.Close()
		return nil, err
	}
	if legacy {
		if err := migrateLegacy(db); err != nil {
			_ = db.Close()
			return nil, err
		}
	}
	if _, err := db.Exec(schema); err != nil {
		_ = db.Close()
		return nil, err
	}
	if err := ensureDefaultCanvas(db); err != nil {
		_ = db.Close()
		return nil, err
	}
	if err := migratePersonColumns(db); err != nil {
		_ = db.Close()
		return nil, err
	}
	return &Store{db: db}, nil
}

func tableExists(db *sql.DB, table string) (bool, error) {
	var name string
	err := db.QueryRow(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`, table).Scan(&name)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

func columnExists(db *sql.DB, table, column string) (bool, error) {
	rows, err := db.Query(`PRAGMA table_info(` + table + `)`)
	if err != nil {
		return false, err
	}
	defer rows.Close()
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			return false, err
		}
		if name == column {
			return true, nil
		}
	}
	return false, rows.Err()
}

func migratePersonColumns(db *sql.DB) error {
	birthCalendarColumn := `ALTER TABLE persons ADD COLUMN birth_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (birth_calendar IN ('solar','lunar'))`
	birthLeapMonthColumn := `ALTER TABLE persons ADD COLUMN birth_leap_month INTEGER NOT NULL DEFAULT 0`
	hasCalendar, err := columnExists(db, "persons", "birth_calendar")
	if err != nil {
		return err
	}
	if !hasCalendar {
		if _, err := db.Exec(birthCalendarColumn); err != nil {
			return err
		}
	}
	hasLeapMonth, err := columnExists(db, "persons", "birth_leap_month")
	if err != nil {
		return err
	}
	if !hasLeapMonth {
		if _, err := db.Exec(birthLeapMonthColumn); err != nil {
			return err
		}
	}
	return nil
}

func needsMigration(db *sql.DB) (bool, error) {
	exists, err := tableExists(db, "persons")
	if err != nil || !exists {
		return false, err
	}
	hasCanvas, err := columnExists(db, "persons", "canvas_id")
	if err != nil {
		return false, err
	}
	return !hasCanvas, nil
}

func migrateLegacy(db *sql.DB) error {
	if _, err := db.Exec(`PRAGMA foreign_keys = OFF`); err != nil {
		return err
	}
	defer func() { _, _ = db.Exec(`PRAGMA foreign_keys = ON`) }()

	relExists, err := tableExists(db, "relationships")
	if err != nil {
		return err
	}

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if relExists {
		if _, err := tx.Exec(`ALTER TABLE relationships RENAME TO relationships_old`); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`ALTER TABLE persons RENAME TO persons_old`); err != nil {
		return err
	}
	if _, err := tx.Exec(tablesSchema); err != nil {
		return err
	}

	canvasID := uuid.NewString()
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := tx.Exec(
		`INSERT INTO canvases (id, name, created_at, updated_at) VALUES (?,?,?,?)`,
		canvasID, defaultCanvasName, now, now,
	); err != nil {
		return err
	}

	if _, err := tx.Exec(`
		INSERT INTO persons (id, canvas_id, name, avatar_url, gender, birth_date, death_date, is_deceased, address, occupation, pos_x, pos_y, created_at, updated_at)
		SELECT id, ?, name, avatar_url, gender, birth_date, death_date, is_deceased, address, occupation, pos_x, pos_y, created_at, updated_at
		FROM persons_old`, canvasID); err != nil {
		return err
	}
	if relExists {
		if _, err := tx.Exec(`
			INSERT INTO relationships (id, canvas_id, type, from_person_id, to_person_id, is_divorced, marriage_date, divorce_date, parent_type, parent_role, created_at, updated_at)
			SELECT id, ?, type, from_person_id, to_person_id, is_divorced, marriage_date, divorce_date, parent_type, parent_role, created_at, updated_at
			FROM relationships_old`, canvasID); err != nil {
			return err
		}
		if _, err := tx.Exec(`DROP TABLE relationships_old`); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`DROP TABLE persons_old`); err != nil {
		return err
	}
	if _, err := tx.Exec(indexesSchema); err != nil {
		return err
	}
	return tx.Commit()
}

func ensureDefaultCanvas(db *sql.DB) error {
	var count int
	if err := db.QueryRow(`SELECT COUNT(*) FROM canvases`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, err := db.Exec(
		`INSERT INTO canvases (id, name, created_at, updated_at) VALUES (?,?,?,?)`,
		uuid.NewString(), defaultCanvasName, now, now,
	)
	return err
}

func (s *Store) Close() error { return s.db.Close() }

func ptr(ns sql.NullString) *string {
	if !ns.Valid {
		return nil
	}
	v := ns.String
	return &v
}

func nullStr(p *string) sql.NullString {
	if p == nil {
		return sql.NullString{}
	}
	return sql.NullString{String: *p, Valid: true}
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
