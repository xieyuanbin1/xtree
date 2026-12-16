package service

import (
	"context"
	"path/filepath"
	"testing"

	"xtree/backend/internal/model"
	"xtree/backend/internal/store"
)

func defaultCanvasID(t *testing.T, s *Service) string {
	t.Helper()
	canvases, err := s.ListCanvases(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(canvases) == 0 {
		t.Fatal("no canvas available")
	}
	return canvases[0].ID
}

func newTestService(t *testing.T) *Service {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	return New(st)
}

func TestCreatePersonValidation(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)

	bad := []model.PersonInput{
		{Name: "   "},
		{Name: "A", Gender: "other"},
		{Name: "A", BirthDate: "1990-02-30"},
		{Name: "A", BirthDate: "2000-01-01", DeathDate: "1999-12-31"},
		{Name: "A", BirthDate: "2099"},
	}
	for i, in := range bad {
		if _, err := s.CreatePerson(ctx, cid, in); err == nil {
			t.Fatalf("case %d expected error", i)
		}
	}

	p, err := s.CreatePerson(ctx, cid, model.PersonInput{Name: " 张三 ", Gender: "male", BirthDate: "1950-03", DeathDate: "2020-05-01"})
	if err != nil {
		t.Fatal(err)
	}
	if p.Name != "张三" || !p.IsDeceased || p.DeathDate == nil {
		t.Fatalf("unexpected person: %+v", p)
	}

	p2, err := s.CreatePerson(ctx, cid, model.PersonInput{Name: "李四", IsDeceased: true})
	if err != nil || !p2.IsDeceased || p2.DeathDate != nil || p2.Gender != "unknown" {
		t.Fatalf("deceased with unknown date: %+v %v", p2, err)
	}

	p3, err := s.CreatePerson(ctx, cid, model.PersonInput{Name: "王五", DeathDate: "2021"})
	if err != nil || !p3.IsDeceased {
		t.Fatalf("death date should imply deceased: %+v %v", p3, err)
	}
}
