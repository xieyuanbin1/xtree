package service

import (
	"context"
	"strings"
	"testing"

	"xtree/backend/internal/model"
)

func mustPerson(t *testing.T, s *Service, ctx context.Context, canvasID, name, gender string) *model.Person {
	t.Helper()
	p, err := s.CreatePerson(ctx, canvasID, model.PersonInput{Name: name, Gender: gender})
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func TestRelationshipRules(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)
	mk := func(name, gender string) *model.Person {
		return mustPerson(t, s, ctx, cid, name, gender)
	}

	// 1. self relation and unknown person fail
	a, b := mk("A", "male"), mk("B", "female")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: a.ID, ToPersonID: a.ID,
	}); err == nil {
		t.Fatal("self relationship should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: a.ID, ToPersonID: "missing-id",
	}); err == nil {
		t.Fatal("unknown person should fail")
	}

	// 2. spouse creation success, canonicalization, duplicate rejection
	sp, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: a.ID, ToPersonID: b.ID, MarriageDate: "1980-01-01",
	})
	if err != nil {
		t.Fatal("create spouse:", err)
	}
	lo, hi := a.ID, b.ID
	if lo > hi {
		lo, hi = hi, lo
	}
	if sp.FromPersonID != lo || sp.ToPersonID != hi {
		t.Fatalf("spouse not canonicalized: %s -> %s", sp.FromPersonID, sp.ToPersonID)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: b.ID, ToPersonID: a.ID,
	}); err == nil {
		t.Fatal("duplicate spouse should fail")
	}

	// 3. spouse dates rules
	d, e := mk("D", "male"), mk("E", "female")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: d.ID, ToPersonID: e.ID, MarriageDate: "1990-05-01", DivorceDate: "1989-01-01",
	}); err == nil {
		t.Fatal("divorce before marriage should fail")
	}
	sp2, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: d.ID, ToPersonID: e.ID, MarriageDate: "1990-05", DivorceDate: "1992-06-01",
	})
	if err != nil {
		t.Fatal("create divorced spouse:", err)
	}
	if !sp2.IsDivorced || sp2.DivorceDate == nil {
		t.Fatalf("divorce date should imply isDivorced: %+v", sp2)
	}
	sp2, err = s.UpdateRelationship(ctx, cid, sp2.ID, model.RelationshipUpdateInput{
		IsDivorced: false, MarriageDate: "1990-05", DivorceDate: "",
	})
	if err != nil {
		t.Fatal("update spouse:", err)
	}
	if sp2.IsDivorced || sp2.DivorceDate != nil {
		t.Fatalf("isDivorced=false should clear divorce date: %+v", sp2)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: d.ID, ToPersonID: mk("F", "female").ID, MarriageDate: "2099-01-01",
	}); err == nil {
		t.Fatal("future marriage date should fail")
	}

	// 4. multiple spouses allowed; spouse + parent_child same pair rejected
	g := mk("G", "male")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: a.ID, ToPersonID: g.ID,
	}); err != nil {
		t.Fatal("second spouse should succeed:", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: a.ID, ToPersonID: b.ID, ParentRole: "father",
	}); err == nil {
		t.Fatal("parent_child on existing spouse pair should fail")
	}

	// 5. type-specific field conflicts
	h, i := mk("H", "male"), mk("I", "female")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: h.ID, ToPersonID: i.ID, ParentType: "biological",
	}); err == nil {
		t.Fatal("spouse with parentType should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: h.ID, ToPersonID: i.ID, ParentRole: "father",
	}); err == nil {
		t.Fatal("spouse with parentRole should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: i.ID, ParentRole: "father", IsDivorced: true,
	}); err == nil {
		t.Fatal("parent_child with isDivorced should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: i.ID, ParentRole: "father", MarriageDate: "1990",
	}); err == nil {
		t.Fatal("parent_child with marriageDate should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: i.ID, ParentRole: "father", DivorceDate: "1991",
	}); err == nil {
		t.Fatal("parent_child with divorceDate should fail")
	}

	// 6. parentRole required/valid; parentType defaults to biological
	child := mk("child1", "unknown")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: child.ID,
	}); err == nil {
		t.Fatal("missing parentRole should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: child.ID, ParentRole: "uncle",
	}); err == nil {
		t.Fatal("invalid parentRole should fail")
	}
	r, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: child.ID, ParentRole: "father",
	})
	if err != nil {
		t.Fatal("create father:", err)
	}
	if r.ParentType == nil || *r.ParentType != "biological" {
		t.Fatalf("parentType should default biological: %+v", r)
	}

	// 7. role uniqueness: bio father + bio mother ok; second bio father fails; adoptive father+mother ok (4 total)
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: i.ID, ToPersonID: child.ID, ParentRole: "mother",
	}); err != nil {
		t.Fatal("create mother:", err)
	}
	otherFather := mk("father2", "male")
	_, err = s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: otherFather.ID, ToPersonID: child.ID, ParentRole: "father",
	})
	if err == nil || !strings.Contains(err.Error(), "生父") {
		t.Fatalf("second bio father should fail with 生父: %v", err)
	}
	adoptiveFather := mk("adoptiveFather", "male")
	adoptiveMother := mk("adoptiveMother", "female")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: adoptiveFather.ID, ToPersonID: child.ID, ParentType: "adoptive", ParentRole: "father",
	}); err != nil {
		t.Fatal("create adoptive father:", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: adoptiveMother.ID, ToPersonID: child.ID, ParentType: "adoptive", ParentRole: "mother",
	}); err != nil {
		t.Fatal("create adoptive mother:", err)
	}
	rels, err := s.store.ListRelationships(ctx, cid)
	if err != nil {
		t.Fatal(err)
	}
	count := 0
	for _, rel := range rels {
		if rel.Type == "parent_child" && rel.ToPersonID == child.ID {
			count++
		}
	}
	if count != 4 {
		t.Fatalf("expected 4 parent relations for child, got %d", count)
	}

	// 8. same pair biological vs adoptive rejected as duplicate
	dupChild := mk("child2", "unknown")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: dupChild.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal("create bio father on child2:", err)
	}
	_, err = s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: h.ID, ToPersonID: dupChild.ID, ParentType: "adoptive", ParentRole: "father",
	})
	if err == nil || !strings.Contains(err.Error(), "关系已存在") {
		t.Fatalf("same pair adoptive should fail with 关系已存在: %v", err)
	}

	// 9. cycle detection: A->B then B->A fails; A->B->C then C->A fails; A->C succeeds
	pA, pB, pC := mk("cycA", "male"), mk("cycB", "female"), mk("cycC", "male")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: pA.ID, ToPersonID: pB.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal("A->B:", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: pB.ID, ToPersonID: pA.ID, ParentRole: "mother",
	}); err == nil {
		t.Fatal("B->A should be cycle")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: pB.ID, ToPersonID: pC.ID, ParentRole: "mother",
	}); err != nil {
		t.Fatal("B->C:", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: pC.ID, ToPersonID: pA.ID, ParentRole: "father",
	}); err == nil {
		t.Fatal("C->A should be cycle")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: pA.ID, ToPersonID: pC.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal("A->C should succeed:", err)
	}

	// 10. co-parents without spouse relation
	dad, mom := mk("coDad", "male"), mk("coMom", "female")
	coChild := mk("coChild", "unknown")
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: dad.ID, ToPersonID: coChild.ID, ParentRole: "father",
	}); err != nil {
		t.Fatal("co-parent father:", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: mom.ID, ToPersonID: coChild.ID, ParentRole: "mother",
	}); err != nil {
		t.Fatal("co-parent mother:", err)
	}

	// 11. updates: spouse; parent_child role uniqueness
	spouseRel, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: dad.ID, ToPersonID: mom.ID,
	})
	if err != nil {
		t.Fatal("dad-mom spouse:", err)
	}
	updated, err := s.UpdateRelationship(ctx, cid, spouseRel.ID, model.RelationshipUpdateInput{
		IsDivorced: true, MarriageDate: "1990", DivorceDate: "2000-06",
	})
	if err != nil {
		t.Fatal("update spouse divorce:", err)
	}
	if !updated.IsDivorced || updated.DivorceDate == nil || *updated.DivorceDate != "2000-06" {
		t.Fatalf("unexpected spouse update: %+v", updated)
	}

	// Create two parents for another child, then try switching one into a taken role.
	updChild := mk("updChild", "unknown")
	f1 := mk("updFather1", "male")
	m1 := mk("updMother1", "female")
	fRel, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: f1.ID, ToPersonID: updChild.ID, ParentRole: "father",
	})
	if err != nil {
		t.Fatal("upd father:", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: m1.ID, ToPersonID: updChild.ID, ParentRole: "mother",
	}); err != nil {
		t.Fatal("upd mother:", err)
	}
	if _, err := s.UpdateRelationship(ctx, cid, fRel.ID, model.RelationshipUpdateInput{
		ParentType: "biological", ParentRole: "mother",
	}); err == nil || !strings.Contains(err.Error(), "生母") {
		t.Fatalf("role conflict update should fail with 生母: %v", err)
	}
	updatedRel, err := s.UpdateRelationship(ctx, cid, fRel.ID, model.RelationshipUpdateInput{
		ParentType: "adoptive", ParentRole: "father",
	})
	if err != nil {
		t.Fatal("update to adoptive father:", err)
	}
	if updatedRel.ParentType == nil || *updatedRel.ParentType != "adoptive" || updatedRel.ParentRole == nil || *updatedRel.ParentRole != "father" {
		t.Fatalf("unexpected parent_child update: %+v", updatedRel)
	}

	// 12. delete then recreate same relationship succeeds
	if err := s.DeleteRelationship(ctx, cid, spouseRel.ID); err != nil {
		t.Fatal("delete relationship:", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: dad.ID, ToPersonID: mom.ID,
	}); err != nil {
		t.Fatal("recreate after delete:", err)
	}
}
