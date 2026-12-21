package store

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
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
	if err := migrateRelationshipSchema(db); err != nil {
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

var personColumnMigrations = []struct {
	name string
	ddl  string
}{
	{"birth_calendar", `ALTER TABLE persons ADD COLUMN birth_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (birth_calendar IN ('solar','lunar'))`},
	{"birth_leap_month", `ALTER TABLE persons ADD COLUMN birth_leap_month INTEGER NOT NULL DEFAULT 0`},
	{"genealogy_name", `ALTER TABLE persons ADD COLUMN genealogy_name TEXT`},
	{"courtesy_name", `ALTER TABLE persons ADD COLUMN courtesy_name TEXT`},
	{"aliases", `ALTER TABLE persons ADD COLUMN aliases TEXT`},
	{"birth_date_approx", `ALTER TABLE persons ADD COLUMN birth_date_approx INTEGER NOT NULL DEFAULT 0`},
	{"birth_time", `ALTER TABLE persons ADD COLUMN birth_time TEXT`},
	{"death_calendar", `ALTER TABLE persons ADD COLUMN death_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (death_calendar IN ('solar','lunar'))`},
	{"death_leap_month", `ALTER TABLE persons ADD COLUMN death_leap_month INTEGER NOT NULL DEFAULT 0`},
	{"death_date_approx", `ALTER TABLE persons ADD COLUMN death_date_approx INTEGER NOT NULL DEFAULT 0`},
	{"death_time", `ALTER TABLE persons ADD COLUMN death_time TEXT`},
	{"address_lat", `ALTER TABLE persons ADD COLUMN address_lat REAL`},
	{"address_lng", `ALTER TABLE persons ADD COLUMN address_lng REAL`},
	{"native_place", `ALTER TABLE persons ADD COLUMN native_place TEXT`},
	{"birth_place", `ALTER TABLE persons ADD COLUMN birth_place TEXT`},
	{"death_place", `ALTER TABLE persons ADD COLUMN death_place TEXT`},
	{"burial_place", `ALTER TABLE persons ADD COLUMN burial_place TEXT`},
	{"rank_in_family", `ALTER TABLE persons ADD COLUMN rank_in_family TEXT`},
	{"generation_name", `ALTER TABLE persons ADD COLUMN generation_name TEXT`},
	{"branch", `ALTER TABLE persons ADD COLUMN branch TEXT`},
	{"generation_number", `ALTER TABLE persons ADD COLUMN generation_number INTEGER`},
	{"education", `ALTER TABLE persons ADD COLUMN education TEXT`},
	{"title", `ALTER TABLE persons ADD COLUMN title TEXT`},
	{"achievements", `ALTER TABLE persons ADD COLUMN achievements TEXT`},
	{"bio", `ALTER TABLE persons ADD COLUMN bio TEXT`},
	{"notes", `ALTER TABLE persons ADD COLUMN notes TEXT`},
	{"phone", `ALTER TABLE persons ADD COLUMN phone TEXT`},
	{"wechat", `ALTER TABLE persons ADD COLUMN wechat TEXT`},
	{"email", `ALTER TABLE persons ADD COLUMN email TEXT`},
	{"tags_json", `ALTER TABLE persons ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]'`},
}

func migratePersonColumns(db *sql.DB) error {
	for _, col := range personColumnMigrations {
		exists, err := columnExists(db, "persons", col.name)
		if err != nil {
			return err
		}
		if exists {
			continue
		}
		if _, err := db.Exec(col.ddl); err != nil {
			return err
		}
	}
	return nil
}

func relationshipsNeedRebuild(db *sql.DB) (bool, error) {
	var ddl sql.NullString
	err := db.QueryRow(`SELECT sql FROM sqlite_master WHERE type='table' AND name='relationships'`).Scan(&ddl)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if !ddl.Valid || !strings.Contains(ddl.String, "'step'") {
		return true, nil
	}
	for _, col := range []string{"parent_type", "parent_role", "child_order", "spouse_order"} {
		exists, err := columnExists(db, "relationships", col)
		if err != nil {
			return false, err
		}
		if !exists {
			return true, nil
		}
	}
	return false, nil
}

// migrateRelationshipSchema rebuilds legacy relationships tables whose CHECK
// constraint does not allow step/foster/heir parent types, while preserving rows.
func migrateRelationshipSchema(db *sql.DB) error {
	need, err := relationshipsNeedRebuild(db)
	if err != nil || !need {
		return err
	}
	if _, err := db.Exec(`PRAGMA foreign_keys = OFF`); err != nil {
		return err
	}
	defer func() { _, _ = db.Exec(`PRAGMA foreign_keys = ON`) }()

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec(`ALTER TABLE relationships RENAME TO relationships_old`); err != nil {
		return err
	}
	if _, err := tx.Exec(relationshipsTableSchema); err != nil {
		return err
	}
	oldCols := map[string]bool{}
	rows, err := tx.Query(`PRAGMA table_info(relationships_old)`)
	if err != nil {
		return err
	}
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err != nil {
			rows.Close()
			return err
		}
		oldCols[name] = true
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()

	baseCols := []string{
		"id", "canvas_id", "type", "from_person_id", "to_person_id", "is_divorced",
		"marriage_date", "divorce_date", "parent_type", "parent_role",
		"child_order", "spouse_order", "created_at", "updated_at",
	}
	copyCols := make([]string, 0, len(baseCols)+2)
	for _, col := range baseCols {
		if oldCols[col] {
			copyCols = append(copyCols, col)
		}
	}
	if len(copyCols) > 0 {
		list := strings.Join(copyCols, ", ")
		if _, err := tx.Exec(`INSERT INTO relationships (` + list + `) SELECT ` + list + ` FROM relationships_old`); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`DROP TABLE relationships_old`); err != nil {
		return err
	}
	if _, err := tx.Exec(indexesSchema); err != nil {
		return err
	}
	return tx.Commit()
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

func placeholders(n int) string {
	if n <= 0 {
		return ""
	}
	return strings.TrimSuffix(strings.Repeat("?,", n), ",")
}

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

func nullFloat(p *float64) sql.NullFloat64 {
	if p == nil {
		return sql.NullFloat64{}
	}
	return sql.NullFloat64{Float64: *p, Valid: true}
}

func ptrFloat(nf sql.NullFloat64) *float64 {
	if !nf.Valid {
		return nil
	}
	v := nf.Float64
	return &v
}

func nullInt(p *int) sql.NullInt64 {
	if p == nil {
		return sql.NullInt64{}
	}
	return sql.NullInt64{Int64: int64(*p), Valid: true}
}

func ptrInt(ni sql.NullInt64) *int {
	if !ni.Valid {
		return nil
	}
	v := int(ni.Int64)
	return &v
}
