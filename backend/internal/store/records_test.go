package store

import (
	"context"
	"testing"

	"xtree/backend/internal/model"
)

func intPtr(v int) *int       { return &v }
func strPtr(v string) *string { return &v }

func TestOldMultiCanvasMigrationExtendsRelationshipsAndRecords(t *testing.T) {
	path := createOldMultiCanvasDB(t)
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	cv := defaultCanvasForTest(t, s, "c1")

	p3 := &model.Person{
		ID: "p3", CanvasID: "c1", Name: "后人", Gender: "female",
		CreatedAt: testNow, UpdatedAt: testNow,
	}
	p4 := &model.Person{
		ID: "p4", CanvasID: "c1", Name: "配偶", Gender: "male",
		CreatedAt: testNow, UpdatedAt: testNow,
	}
	for _, p := range []*model.Person{p3, p4} {
		if err := s.CreatePerson(ctx, p); err != nil {
			t.Fatal(err)
		}
	}

	stepRel := &model.Relationship{
		ID: "r-step", CanvasID: "c1", Type: "parent_child",
		FromPersonID: "p3", ToPersonID: "p1",
		ParentType: strPtr("heir"), ParentRole: strPtr("mother"),
		ChildOrder: intPtr(2), CreatedAt: testNow, UpdatedAt: testNow,
	}
	if err := s.CreateRelationship(ctx, stepRel); err != nil {
		t.Fatalf("migrated relationships table should accept extended parent_type: %v", err)
	}
	spouse := &model.Relationship{
		ID: "r-spouse", CanvasID: "c1", Type: "spouse",
		FromPersonID: "p3", ToPersonID: "p4", SpouseOrder: intPtr(2),
		CreatedAt: testNow, UpdatedAt: testNow,
	}
	if err := s.CreateRelationship(ctx, spouse); err != nil {
		t.Fatal(err)
	}

	ev := &model.PersonEvent{
		ID: "e1", CanvasID: "c1", PersonID: "p1", Type: "migration", Title: "迁居",
		EventDate: strPtr("1990-05"), CreatedAt: testNow, UpdatedAt: testNow,
	}
	evUndated := &model.PersonEvent{
		ID: "e2", CanvasID: "c1", PersonID: "p1", Type: "other", Title: "无日期",
		CreatedAt: testNow, UpdatedAt: testNow,
	}
	src := &model.PersonSource{
		ID: "s1", CanvasID: "c1", PersonID: "p1", SourceType: "genealogy",
		Title: "族谱", Reliability: "high", CreatedAt: testNow, UpdatedAt: testNow,
	}
	m := &model.PersonMedia{
		ID: "m1", CanvasID: "c1", PersonID: "p1", MediaType: "image",
		Title: strPtr("照片"), URL: "/uploads/a.jpg", SizeBytes: 10,
		CreatedAt: testNow, UpdatedAt: testNow,
	}
	for _, fn := range []func() error{
		func() error { return s.CreateEvent(ctx, ev) },
		func() error { return s.CreateEvent(ctx, evUndated) },
		func() error { return s.CreateSource(ctx, src) },
		func() error { return s.CreateMedia(ctx, m) },
	} {
		if err := fn(); err != nil {
			t.Fatal(err)
		}
	}
	events, err := s.ListEvents(ctx, "c1")
	if err != nil || len(events) != 2 || events[0].ID != "e1" || events[1].ID != "e2" {
		t.Fatalf("events should sort dated first: %+v %v", events, err)
	}

	// Close and reopen: migration must be idempotent and columns persisted.
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	gotStep, err := s.GetRelationship(ctx, "c1", "r-step")
	if err != nil || gotStep.ParentType == nil || *gotStep.ParentType != "heir" ||
		gotStep.ChildOrder == nil || *gotStep.ChildOrder != 2 {
		t.Fatalf("extended relationship lost after reopen: %+v %v", gotStep, err)
	}
	gotSpouse, err := s.GetRelationship(ctx, "c1", "r-spouse")
	if err != nil || gotSpouse.SpouseOrder == nil || *gotSpouse.SpouseOrder != 2 {
		t.Fatalf("spouse order lost after reopen: %+v %v", gotSpouse, err)
	}
	legacy, err := s.GetRelationship(ctx, "c1", "r1")
	if err != nil || legacy.MarriageDate == nil || *legacy.MarriageDate != "1980-05-01" {
		t.Fatalf("legacy relationship lost: %+v %v", legacy, err)
	}

	// Deleting the person cascades relationships and records but preserves the canvas.
	if err := s.DeletePerson(ctx, "c1", "p1"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.GetRelationship(ctx, "c1", "r-step"); err != ErrNotFound {
		t.Fatalf("relationship should cascade, got %v", err)
	}
	if list, err := s.ListEvents(ctx, "c1"); err != nil || len(list) != 0 {
		t.Fatalf("events should cascade, got %+v %v", list, err)
	}
	if list, err := s.ListSources(ctx, "c1"); err != nil || len(list) != 0 {
		t.Fatalf("sources should cascade, got %+v %v", list, err)
	}
	if list, err := s.ListMedia(ctx, "c1"); err != nil || len(list) != 0 {
		t.Fatalf("media should cascade, got %+v %v", list, err)
	}
	if _, err := s.GetCanvas(ctx, cv.ID); err != nil {
		t.Fatalf("canvas should survive: %v", err)
	}

	var fk int
	if err := s.db.QueryRow(`PRAGMA foreign_keys`).Scan(&fk); err != nil || fk != 1 {
		t.Fatalf("foreign_keys should be enabled: %d %v", fk, err)
	}
}

func defaultCanvasForTest(t *testing.T, s *Store, id string) model.Canvas {
	t.Helper()
	cv, err := s.GetCanvas(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return *cv
}
