package store

import (
	"context"
	"path/filepath"
	"testing"

	"xtree/backend/internal/model"
)

func TestPersonAndRelationshipCRUD(t *testing.T) {
	ctx := context.Background()
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	now := "2026-12-16T00:00:00Z"
	p1 := &model.Person{ID: "p1", Name: "A", Gender: "male", X: 1, Y: 2, CreatedAt: now, UpdatedAt: now}
	p2 := &model.Person{ID: "p2", Name: "B", Gender: "female", X: 3, Y: 4, CreatedAt: now, UpdatedAt: now}
	if err := s.CreatePerson(ctx, p1); err != nil {
		t.Fatal(err)
	}
	if err := s.CreatePerson(ctx, p2); err != nil {
		t.Fatal(err)
	}
	got, err := s.UpdatePersonPosition(ctx, "p1", 10, 20, now)
	if err != nil || got.X != 10 || got.Y != 20 {
		t.Fatalf("position update failed: %+v %v", got, err)
	}

	r := &model.Relationship{ID: "r1", Type: "spouse", FromPersonID: "p1", ToPersonID: "p2", CreatedAt: now, UpdatedAt: now}
	if err := s.CreateRelationship(ctx, r); err != nil {
		t.Fatal(err)
	}
	found, err := s.FindRelationshipBetweenPair(ctx, "p2", "p1")
	if err != nil || found == nil || found.ID != "r1" {
		t.Fatalf("pair lookup failed: %+v %v", found, err)
	}
	if err := s.DeletePerson(ctx, "p1"); err != nil {
		t.Fatal(err)
	}
	rels, err := s.ListRelationships(ctx)
	if err != nil || len(rels) != 0 {
		t.Fatalf("expected cascade delete, got %v %v", rels, err)
	}
	if _, err := s.GetPerson(ctx, "p1"); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}
