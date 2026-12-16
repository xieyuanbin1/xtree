package store

import (
	"context"
	"database/sql"
	"path/filepath"
	"testing"

	"xtree/backend/internal/model"
)

const testNow = "2026-12-16T00:00:00Z"

func openTestStore(t *testing.T) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })
	return s
}

func defaultCanvas(t *testing.T, s *Store) model.Canvas {
	t.Helper()
	canvases, err := s.ListCanvases(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(canvases) != 1 {
		t.Fatalf("expected 1 default canvas, got %d", len(canvases))
	}
	return canvases[0]
}

func TestPersonAndRelationshipCRUD(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)
	cv := defaultCanvas(t, s)
	if cv.Name != "我的画布" {
		t.Fatalf("unexpected default canvas name: %q", cv.Name)
	}

	p1 := &model.Person{ID: "p1", CanvasID: cv.ID, Name: "A", Gender: "male", X: 1, Y: 2, CreatedAt: testNow, UpdatedAt: testNow}
	p2 := &model.Person{ID: "p2", CanvasID: cv.ID, Name: "B", Gender: "female", X: 3, Y: 4, CreatedAt: testNow, UpdatedAt: testNow}
	if err := s.CreatePerson(ctx, p1); err != nil {
		t.Fatal(err)
	}
	if err := s.CreatePerson(ctx, p2); err != nil {
		t.Fatal(err)
	}
	got, err := s.UpdatePersonPosition(ctx, cv.ID, "p1", 10, 20, testNow)
	if err != nil || got.X != 10 || got.Y != 20 {
		t.Fatalf("position update failed: %+v %v", got, err)
	}
	updated := *p1
	updated.Name = "A2"
	updated.Address = nil
	if err := s.UpdatePerson(ctx, &updated); err != nil {
		t.Fatal(err)
	}
	fetched, err := s.GetPerson(ctx, cv.ID, "p1")
	if err != nil || fetched.Name != "A2" {
		t.Fatalf("get person failed: %+v %v", fetched, err)
	}

	r := &model.Relationship{ID: "r1", CanvasID: cv.ID, Type: "spouse", FromPersonID: "p1", ToPersonID: "p2", CreatedAt: testNow, UpdatedAt: testNow}
	if err := s.CreateRelationship(ctx, r); err != nil {
		t.Fatal(err)
	}
	found, err := s.FindRelationshipBetweenPair(ctx, cv.ID, "p2", "p1")
	if err != nil || found == nil || found.ID != "r1" {
		t.Fatalf("pair lookup failed: %+v %v", found, err)
	}
	if err := s.DeletePerson(ctx, cv.ID, "p1"); err != nil {
		t.Fatal(err)
	}
	rels, err := s.ListRelationships(ctx, cv.ID)
	if err != nil || len(rels) != 0 {
		t.Fatalf("expected cascade delete, got %v %v", rels, err)
	}
	if _, err := s.GetPerson(ctx, cv.ID, "p1"); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

func TestOpenIdempotentDefaultCanvas(t *testing.T) {
	path := filepath.Join(t.TempDir(), "test.db")
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	canvases, err := s.ListCanvases(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(canvases) != 1 || canvases[0].Name != "我的画布" {
		t.Fatalf("unexpected canvases after first open: %+v", canvases)
	}
	firstID := canvases[0].ID
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}

	s, err = Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	canvases, err = s.ListCanvases(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(canvases) != 1 || canvases[0].ID != firstID {
		t.Fatalf("repeated open changed canvases: %+v", canvases)
	}
}

func TestCanvasCRUD(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)
	defaultCanvas(t, s)

	c1 := &model.Canvas{ID: "c1", Name: "画布一", CreatedAt: "2026-12-16T00:00:01Z", UpdatedAt: "2026-12-16T00:00:01Z"}
	c2 := &model.Canvas{ID: "c2", Name: "画布二", CreatedAt: "2026-12-16T00:00:01Z", UpdatedAt: "2026-12-16T00:00:01Z"}
	if err := s.CreateCanvas(ctx, c1); err != nil {
		t.Fatal(err)
	}
	if err := s.CreateCanvas(ctx, c2); err != nil {
		t.Fatal(err)
	}
	got, err := s.GetCanvas(ctx, "c1")
	if err != nil || got.Name != "画布一" {
		t.Fatalf("get canvas: %+v %v", got, err)
	}
	renamed, err := s.UpdateCanvasName(ctx, "c1", "新名称", "2026-12-16T00:00:02Z")
	if err != nil || renamed.Name != "新名称" || renamed.UpdatedAt != "2026-12-16T00:00:02Z" {
		t.Fatalf("rename canvas: %+v %v", renamed, err)
	}
	if _, err := s.UpdateCanvasName(ctx, "missing", "x", testNow); err != ErrNotFound {
		t.Fatalf("rename missing canvas: %v", err)
	}

	list, err := s.ListCanvases(ctx)
	if err != nil {
		t.Fatal(err)
	}
	// default canvas created later than c1/c2 timestamps? default created at real time,
	// c1/c2 have 2026 timestamps; only assert ordering by created_at ASC, id ASC.
	if len(list) != 3 {
		t.Fatalf("expected 3 canvases, got %d", len(list))
	}
	for i := 1; i < len(list); i++ {
		prev, cur := list[i-1], list[i]
		if prev.CreatedAt > cur.CreatedAt || (prev.CreatedAt == cur.CreatedAt && prev.ID > cur.ID) {
			t.Fatalf("canvas list not ordered: %+v", list)
		}
	}

	if err := s.DeleteCanvas(ctx, "c1"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.GetCanvas(ctx, "c1"); err != ErrNotFound {
		t.Fatalf("deleted canvas should be ErrNotFound, got %v", err)
	}
	if err := s.DeleteCanvas(ctx, "c1"); err != ErrNotFound {
		t.Fatalf("delete missing canvas should be ErrNotFound, got %v", err)
	}
}

func TestDeleteCanvasCascade(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)
	def := defaultCanvas(t, s)
	other := &model.Canvas{ID: "c-other", Name: "其他", CreatedAt: testNow, UpdatedAt: testNow}
	if err := s.CreateCanvas(ctx, other); err != nil {
		t.Fatal(err)
	}

	mk := func(canvasID, id string) {
		t.Helper()
		a := &model.Person{ID: id + "-a", CanvasID: canvasID, Name: "A", Gender: "male", CreatedAt: testNow, UpdatedAt: testNow}
		b := &model.Person{ID: id + "-b", CanvasID: canvasID, Name: "B", Gender: "female", CreatedAt: testNow, UpdatedAt: testNow}
		if err := s.CreatePerson(ctx, a); err != nil {
			t.Fatal(err)
		}
		if err := s.CreatePerson(ctx, b); err != nil {
			t.Fatal(err)
		}
		r := &model.Relationship{ID: id + "-r", CanvasID: canvasID, Type: "spouse", FromPersonID: a.ID, ToPersonID: b.ID, CreatedAt: testNow, UpdatedAt: testNow}
		if err := s.CreateRelationship(ctx, r); err != nil {
			t.Fatal(err)
		}
	}
	mk(def.ID, "def")
	mk(other.ID, "oth")

	if err := s.DeleteCanvas(ctx, def.ID); err != nil {
		t.Fatal(err)
	}
	if ps, err := s.ListPersons(ctx, def.ID); err != nil || len(ps) != 0 {
		t.Fatalf("expected no persons in deleted canvas, got %+v %v", ps, err)
	}
	if rels, err := s.ListRelationships(ctx, def.ID); err != nil || len(rels) != 0 {
		t.Fatalf("expected no rels in deleted canvas, got %+v %v", rels, err)
	}
	if ps, err := s.ListPersons(ctx, other.ID); err != nil || len(ps) != 2 {
		t.Fatalf("other canvas persons should remain, got %+v %v", ps, err)
	}
	if rels, err := s.ListRelationships(ctx, other.ID); err != nil || len(rels) != 1 {
		t.Fatalf("other canvas rels should remain, got %+v %v", rels, err)
	}
}

func TestCanvasIsolation(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)
	aCanvas := defaultCanvas(t, s)
	bCanvas := &model.Canvas{ID: "c-b", Name: "B", CreatedAt: testNow, UpdatedAt: testNow}
	if err := s.CreateCanvas(ctx, bCanvas); err != nil {
		t.Fatal(err)
	}

	p1 := &model.Person{ID: "p1", CanvasID: aCanvas.ID, Name: "A", Gender: "male", CreatedAt: testNow, UpdatedAt: testNow}
	p2 := &model.Person{ID: "p2", CanvasID: aCanvas.ID, Name: "B", Gender: "female", CreatedAt: testNow, UpdatedAt: testNow}
	if err := s.CreatePerson(ctx, p1); err != nil {
		t.Fatal(err)
	}
	if err := s.CreatePerson(ctx, p2); err != nil {
		t.Fatal(err)
	}
	r := &model.Relationship{ID: "r1", CanvasID: aCanvas.ID, Type: "spouse", FromPersonID: "p1", ToPersonID: "p2", CreatedAt: testNow, UpdatedAt: testNow}
	if err := s.CreateRelationship(ctx, r); err != nil {
		t.Fatal(err)
	}

	if _, err := s.GetPerson(ctx, bCanvas.ID, "p1"); err != ErrNotFound {
		t.Fatalf("cross-canvas GetPerson: %v", err)
	}
	if ps, err := s.ListPersons(ctx, bCanvas.ID); err != nil || len(ps) != 0 {
		t.Fatalf("cross-canvas ListPersons: %+v %v", ps, err)
	}
	if err := s.DeletePerson(ctx, bCanvas.ID, "p1"); err != ErrNotFound {
		t.Fatalf("cross-canvas DeletePerson: %v", err)
	}
	if _, err := s.GetRelationship(ctx, bCanvas.ID, "r1"); err != ErrNotFound {
		t.Fatalf("cross-canvas GetRelationship: %v", err)
	}
	if rels, err := s.ListRelationships(ctx, bCanvas.ID); err != nil || len(rels) != 0 {
		t.Fatalf("cross-canvas ListRelationships: %+v %v", rels, err)
	}
	if found, err := s.FindRelationshipBetweenPair(ctx, bCanvas.ID, "p1", "p2"); err != nil || found != nil {
		t.Fatalf("cross-canvas FindRelationshipBetweenPair: %+v %v", found, err)
	}
	if err := s.UpdateRelationship(ctx, &model.Relationship{ID: "r1", CanvasID: bCanvas.ID, UpdatedAt: testNow}); err != ErrNotFound {
		t.Fatalf("cross-canvas UpdateRelationship: %v", err)
	}
	if err := s.DeleteRelationship(ctx, bCanvas.ID, "r1"); err != ErrNotFound {
		t.Fatalf("cross-canvas DeleteRelationship: %v", err)
	}
	if err := s.UpdatePerson(ctx, &model.Person{ID: "p1", CanvasID: bCanvas.ID, Name: "X", Gender: "male", UpdatedAt: testNow}); err != ErrNotFound {
		t.Fatalf("cross-canvas UpdatePerson: %v", err)
	}
	if _, err := s.UpdatePersonPosition(ctx, bCanvas.ID, "p1", 1, 2, testNow); err != ErrNotFound {
		t.Fatalf("cross-canvas UpdatePersonPosition: %v", err)
	}
	// original data still intact
	if _, err := s.GetPerson(ctx, aCanvas.ID, "p1"); err != nil {
		t.Fatalf("original person should remain: %v", err)
	}
}

const legacySchema = `
CREATE TABLE persons (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  avatar_url    TEXT,
  gender        TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male','female','unknown')),
  birth_date    TEXT,
  death_date    TEXT,
  is_deceased   INTEGER NOT NULL DEFAULT 0,
  address       TEXT,
  occupation    TEXT,
  pos_x         REAL NOT NULL DEFAULT 0,
  pos_y         REAL NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE TABLE relationships (
  id              TEXT PRIMARY KEY,
  type            TEXT NOT NULL CHECK (type IN ('spouse','parent_child')),
  from_person_id  TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  to_person_id    TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  is_divorced     INTEGER NOT NULL DEFAULT 0,
  marriage_date   TEXT,
  divorce_date    TEXT,
  parent_type     TEXT CHECK (parent_type IN ('biological','adoptive')),
  parent_role     TEXT CHECK (parent_role IN ('father','mother')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  CHECK (from_person_id <> to_person_id),
  UNIQUE (type, from_person_id, to_person_id)
);
CREATE INDEX idx_rel_from ON relationships(from_person_id);
CREATE INDEX idx_rel_to   ON relationships(to_person_id);
`

func createLegacyDB(t *testing.T) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "legacy.db")
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(legacySchema); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`
		INSERT INTO persons (id, name, avatar_url, gender, birth_date, death_date, is_deceased, address, occupation, pos_x, pos_y, created_at, updated_at)
		VALUES
		('p1', '张三', '/uploads/a.png', 'male', '1950-01', '2021-03-04', 1, '北京', '工程师', 12.5, -34.75, '2025-01-01T00:00:00Z', '2025-01-02T00:00:00Z'),
		('p2', '李四', NULL, 'female', '1955', NULL, 0, NULL, NULL, 100, 200, '2025-01-03T00:00:00Z', '2025-01-04T00:00:00Z')`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`
		INSERT INTO relationships (id, type, from_person_id, to_person_id, is_divorced, marriage_date, divorce_date, parent_type, parent_role, created_at, updated_at)
		VALUES ('r1', 'spouse', 'p1', 'p2', 1, '1980-05-01', '1995-06-01', NULL, NULL, '2025-01-05T00:00:00Z', '2025-01-06T00:00:00Z')`); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestLegacyMigration(t *testing.T) {
	path := createLegacyDB(t)
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}

	ctx := context.Background()
	canvases, err := s.ListCanvases(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(canvases) != 1 || canvases[0].Name != "我的画布" {
		t.Fatalf("expected one default canvas, got %+v", canvases)
	}
	cv := canvases[0]

	p1, err := s.GetPerson(ctx, cv.ID, "p1")
	if err != nil {
		t.Fatal(err)
	}
	if p1.CanvasID != cv.ID || p1.Name != "张三" || p1.AvatarURL == nil || *p1.AvatarURL != "/uploads/a.png" ||
		p1.Gender != "male" || p1.BirthDate == nil || *p1.BirthDate != "1950-01" ||
		p1.DeathDate == nil || *p1.DeathDate != "2021-03-04" || !p1.IsDeceased ||
		p1.Address == nil || *p1.Address != "北京" || p1.Occupation == nil || *p1.Occupation != "工程师" ||
		p1.X != 12.5 || p1.Y != -34.75 ||
		p1.CreatedAt != "2025-01-01T00:00:00Z" || p1.UpdatedAt != "2025-01-02T00:00:00Z" {
		t.Fatalf("legacy person fields not preserved: %+v", p1)
	}
	p2, err := s.GetPerson(ctx, cv.ID, "p2")
	if err != nil {
		t.Fatal(err)
	}
	if p2.AvatarURL != nil || p2.DeathDate != nil || p2.IsDeceased || p2.X != 100 || p2.Y != 200 {
		t.Fatalf("legacy p2 not preserved: %+v", p2)
	}
	r, err := s.GetRelationship(ctx, cv.ID, "r1")
	if err != nil {
		t.Fatal(err)
	}
	if r.CanvasID != cv.ID || r.Type != "spouse" || r.FromPersonID != "p1" || r.ToPersonID != "p2" ||
		!r.IsDivorced || r.MarriageDate == nil || *r.MarriageDate != "1980-05-01" ||
		r.DivorceDate == nil || *r.DivorceDate != "1995-06-01" {
		t.Fatalf("legacy relationship not preserved: %+v", r)
	}
	if r.CreatedAt != "2025-01-05T00:00:00Z" || r.UpdatedAt != "2025-01-06T00:00:00Z" {
		t.Fatalf("legacy relationship timestamps not preserved: %+v", r)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}

	// repeated Open is idempotent
	s, err = Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	canvases, err = s.ListCanvases(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(canvases) != 1 || canvases[0].ID != cv.ID {
		t.Fatalf("repeated open changed canvases: %+v", canvases)
	}
	if people, err := s.ListPersons(ctx, cv.ID); err != nil || len(people) != 2 {
		t.Fatalf("expected 2 persons after reopen, got %d %v", len(people), err)
	}
	if rels, err := s.ListRelationships(ctx, cv.ID); err != nil || len(rels) != 1 {
		t.Fatalf("expected 1 relationship after reopen, got %d %v", len(rels), err)
	}

	// deleting default canvas cascades existing migrated data
	if err := s.DeleteCanvas(ctx, cv.ID); err != nil {
		t.Fatal(err)
	}
	if people, err := s.ListPersons(ctx, cv.ID); err != nil || len(people) != 0 {
		t.Fatalf("expected migrated persons cascade deleted, got %+v %v", people, err)
	}
	if rels, err := s.ListRelationships(ctx, cv.ID); err != nil || len(rels) != 0 {
		t.Fatalf("expected migrated relationships cascade deleted, got %+v %v", rels, err)
	}
}

func TestLegacyMigrationForeignKeysEnabled(t *testing.T) {
	path := createLegacyDB(t)
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	ctx := context.Background()

	var fk int
	if err := s.db.QueryRow(`PRAGMA foreign_keys`).Scan(&fk); err != nil {
		t.Fatal(err)
	}
	if fk != 1 {
		t.Fatalf("expected foreign_keys=1, got %d", fk)
	}
	cv := defaultCanvas(t, s)
	if err := s.DeletePerson(ctx, cv.ID, "p1"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.GetRelationship(ctx, cv.ID, "r1"); err != ErrNotFound {
		t.Fatalf("expected relationship cascade deleted, got %v", err)
	}
}
