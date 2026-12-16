package service

import (
	"context"
	"errors"
	"strings"
	"testing"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
)

func assertAppErr(t *testing.T, err error, status int, message string) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected error %d %q, got nil", status, message)
	}
	var ae *apperr.Error
	if !errors.As(err, &ae) {
		t.Fatalf("expected apperr, got %T: %v", err, err)
	}
	if ae.Status != status || ae.Message != message {
		t.Fatalf("expected %d %q, got %d %q", status, message, ae.Status, ae.Message)
	}
}

func TestCanvasCRUDAndValidation(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()

	list, err := s.ListCanvases(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || list[0].Name != "我的画布" {
		t.Fatalf("expected default canvas, got %+v", list)
	}

	created, err := s.CreateCanvas(ctx, "  测试画布  ")
	if err != nil {
		t.Fatal(err)
	}
	if created.Name != "测试画布" {
		t.Fatalf("canvas name not trimmed: %q", created.Name)
	}
	if created.CreatedAt != created.UpdatedAt || created.CreatedAt == "" {
		t.Fatalf("unexpected canvas timestamps: %+v", created)
	}

	renamed, err := s.RenameCanvas(ctx, created.ID, "  新名称 ")
	if err != nil {
		t.Fatal(err)
	}
	if renamed.Name != "新名称" || renamed.ID != created.ID {
		t.Fatalf("unexpected renamed canvas: %+v", renamed)
	}

	for _, bad := range []string{"", "   ", strings.Repeat("字", 51)} {
		_, err := s.CreateCanvas(ctx, bad)
		assertAppErr(t, err, 400, "请输入画布名称（1-50个字符）")
		_, err = s.RenameCanvas(ctx, created.ID, bad)
		assertAppErr(t, err, 400, "请输入画布名称（1-50个字符）")
	}
	if _, err := s.CreateCanvas(ctx, strings.Repeat("字", 50)); err != nil {
		t.Fatalf("50 rune canvas name should be accepted: %v", err)
	}

	_, err = s.RenameCanvas(ctx, "missing", "有效名称")
	assertAppErr(t, err, 404, "画布不存在")
	err = s.DeleteCanvas(ctx, "missing")
	assertAppErr(t, err, 404, "画布不存在")
}

func TestDeleteCanvasLastGuardAndCascade(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	defaults, err := s.ListCanvases(ctx)
	if err != nil {
		t.Fatal(err)
	}
	aID := defaults[0].ID

	err = s.DeleteCanvas(ctx, aID)
	assertAppErr(t, err, 400, "至少保留一个画布")
	// Unknown ids still report not found even when only the last canvas exists.
	err = s.DeleteCanvas(ctx, "missing")
	assertAppErr(t, err, 404, "画布不存在")

	b, err := s.CreateCanvas(ctx, "画布B")
	if err != nil {
		t.Fatal(err)
	}

	pa, err := s.CreatePerson(ctx, aID, model.PersonInput{Name: "A人", Gender: "male"})
	if err != nil {
		t.Fatal(err)
	}
	pa2, err := s.CreatePerson(ctx, aID, model.PersonInput{Name: "A人2", Gender: "female"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateRelationship(ctx, aID, model.RelationshipInput{
		Type: "spouse", FromPersonID: pa.ID, ToPersonID: pa2.ID,
	}); err != nil {
		t.Fatal(err)
	}
	// Also put an unfiltered person that should go away when deleting aID; use same canvas to test cascade.
	pb, err := s.CreatePerson(ctx, b.ID, model.PersonInput{Name: "B人", Gender: "male"})
	if err != nil {
		t.Fatal(err)
	}

	if err := s.DeleteCanvas(ctx, aID); err != nil {
		t.Fatal(err)
	}
	if ps, err := s.ListPersons(ctx, aID); err == nil && len(ps) != 0 {
		t.Fatalf("deleted canvas persons should be gone, got %+v", ps)
	}
	if rels, err := s.ListRelationships(ctx, aID); err == nil && len(rels) != 0 {
		t.Fatalf("deleted canvas relations should be gone, got %+v", rels)
	}
	if ps, err := s.ListPersons(ctx, b.ID); err != nil || len(ps) != 1 || ps[0].ID != pb.ID {
		t.Fatalf("other canvas data should remain, got %+v %v", ps, err)
	}
	// second canvas deletion is now the last one -> guard
	err = s.DeleteCanvas(ctx, b.ID)
	assertAppErr(t, err, 400, "至少保留一个画布")
}

func TestNonexistentCanvas(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	missing := "no-such-canvas"

	_, err := s.GetGraph(ctx, missing)
	assertAppErr(t, err, 404, "画布不存在")
	_, err = s.ListPersons(ctx, missing)
	assertAppErr(t, err, 404, "画布不存在")
	_, err = s.ListRelationships(ctx, missing)
	assertAppErr(t, err, 404, "画布不存在")
	_, err = s.CreatePerson(ctx, missing, model.PersonInput{Name: "张三", Gender: "male"})
	assertAppErr(t, err, 404, "画布不存在")
	_, err = s.CreateRelationship(ctx, missing, model.RelationshipInput{
		Type: "spouse", FromPersonID: "p1", ToPersonID: "p2",
	})
	assertAppErr(t, err, 404, "画布不存在")
}

func TestCrossCanvasPersonAndRelationshipAccess(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	aID := defaultCanvasID(t, s)
	b, err := s.CreateCanvas(ctx, "画布B")
	if err != nil {
		t.Fatal(err)
	}
	bID := b.ID

	a1, err := s.CreatePerson(ctx, aID, model.PersonInput{Name: "A1", Gender: "male"})
	if err != nil {
		t.Fatal(err)
	}
	a2, err := s.CreatePerson(ctx, aID, model.PersonInput{Name: "A2", Gender: "female"})
	if err != nil {
		t.Fatal(err)
	}
	rel, err := s.CreateRelationship(ctx, aID, model.RelationshipInput{
		Type: "spouse", FromPersonID: a1.ID, ToPersonID: a2.ID,
	})
	if err != nil {
		t.Fatal(err)
	}
	b1, err := s.CreatePerson(ctx, bID, model.PersonInput{Name: "B1", Gender: "male"})
	if err != nil {
		t.Fatal(err)
	}

	_, err = s.GetPerson(ctx, bID, a1.ID)
	assertAppErr(t, err, 404, "人物不存在")
	_, err = s.UpdatePerson(ctx, bID, a1.ID, model.PersonInput{Name: "X", Gender: "male"})
	assertAppErr(t, err, 404, "人物不存在")
	x, y := 1.0, 2.0
	_, err = s.UpdatePersonPosition(ctx, bID, a1.ID, model.PositionInput{X: &x, Y: &y})
	assertAppErr(t, err, 404, "人物不存在")
	err = s.DeletePerson(ctx, bID, a1.ID)
	assertAppErr(t, err, 404, "人物不存在")

	// relationship with one person from another canvas
	_, err = s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "spouse", FromPersonID: a1.ID, ToPersonID: b1.ID,
	})
	assertAppErr(t, err, 400, "关联人物不存在")
	// relationship between two persons from another canvas
	_, err = s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "spouse", FromPersonID: a1.ID, ToPersonID: a2.ID,
	})
	assertAppErr(t, err, 400, "关联人物不存在")

	_, err = s.UpdateRelationship(ctx, bID, rel.ID, model.RelationshipUpdateInput{IsDivorced: true})
	assertAppErr(t, err, 404, "关系不存在")
	err = s.DeleteRelationship(ctx, bID, rel.ID)
	assertAppErr(t, err, 404, "关系不存在")

	// graph/list of B must not see A's data
	g, err := s.GetGraph(ctx, bID)
	if err != nil {
		t.Fatal(err)
	}
	if len(g.Persons) != 1 || g.Persons[0].ID != b1.ID || len(g.Relationships) != 0 {
		t.Fatalf("canvas B graph leaked data: %+v", g)
	}
	ga, err := s.GetGraph(ctx, aID)
	if err != nil {
		t.Fatal(err)
	}
	if len(ga.Persons) != 2 || len(ga.Relationships) != 1 {
		t.Fatalf("canvas A data should remain intact: %+v", ga)
	}
}

func TestCanvasIsolatedRoleUniquenessAndCycle(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	aID := defaultCanvasID(t, s)
	b, err := s.CreateCanvas(ctx, "画布B")
	if err != nil {
		t.Fatal(err)
	}
	bID := b.ID

	// Canvas A: chain a1 -> a2 -> a3 with father roles
	a1, _ := s.CreatePerson(ctx, aID, model.PersonInput{Name: "a1", Gender: "male"})
	a2, _ := s.CreatePerson(ctx, aID, model.PersonInput{Name: "a2", Gender: "male"})
	a3, _ := s.CreatePerson(ctx, aID, model.PersonInput{Name: "a3", Gender: "male"})
	if _, err := s.CreateRelationship(ctx, aID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: a1.ID, ToPersonID: a2.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateRelationship(ctx, aID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: a2.ID, ToPersonID: a3.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal(err)
	}

	// Canvas B: same father role must be allowed; reverse direction relative to A's chain allowed.
	b1, _ := s.CreatePerson(ctx, bID, model.PersonInput{Name: "b1", Gender: "male"})
	b2, _ := s.CreatePerson(ctx, bID, model.PersonInput{Name: "b2", Gender: "male"})
	b3, _ := s.CreatePerson(ctx, bID, model.PersonInput{Name: "b3", Gender: "male"})
	if _, err := s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: b1.ID, ToPersonID: b2.ID, ParentRole: "father",
	}); err != nil {
		t.Fatalf("same role in another canvas should succeed: %v", err)
	}
	if _, err := s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: b3.ID, ToPersonID: b1.ID, ParentRole: "father",
	}); err != nil {
		t.Fatalf("reverse-direction relation in another canvas should succeed: %v", err)
	}
	// Role uniqueness still enforced within B.
	b4, _ := s.CreatePerson(ctx, bID, model.PersonInput{Name: "b4", Gender: "male"})
	_, err = s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: b4.ID, ToPersonID: b1.ID, ParentRole: "father",
	})
	assertAppErr(t, err, 400, "该子女已存在生父")
	// Cycle detection still enforced within B.
	c1, _ := s.CreatePerson(ctx, bID, model.PersonInput{Name: "c1", Gender: "male"})
	c2, _ := s.CreatePerson(ctx, bID, model.PersonInput{Name: "c2", Gender: "male"})
	c3, _ := s.CreatePerson(ctx, bID, model.PersonInput{Name: "c3", Gender: "male"})
	if _, err := s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: c1.ID, ToPersonID: c2.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: c2.ID, ToPersonID: c3.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal(err)
	}
	_, err = s.CreateRelationship(ctx, bID, model.RelationshipInput{
		Type: "parent_child", FromPersonID: c3.ID, ToPersonID: c1.ID, ParentRole: "father",
	})
	if err == nil || !strings.Contains(err.Error(), "循环") {
		t.Fatalf("cycle in canvas B should be rejected, got %v", err)
	}
}
