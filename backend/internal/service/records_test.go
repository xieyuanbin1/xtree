package service

import (
	"context"
	"math"
	"strings"
	"testing"

	"xtree/backend/internal/model"
)

func intPtr(v int) *int { return &v }

func floatPtr(v float64) *float64 { return &v }

func TestPersonGenealogyProfileRoundtripAndValidation(t *testing.T) {
	s := newFixedNowService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)

	lat, lng, gen := 31.2304, 121.4737, 18
	in := model.PersonInput{
		Name:             " 张三 ",
		Gender:           "male",
		GenealogyName:    "士珍",
		CourtesyName:     "字伯元，号松窗",
		Aliases:          "三娃",
		BirthDate:        "1950-01-02",
		BirthCalendar:    "solar",
		BirthDateApprox:  true,
		BirthTime:        "辰时",
		DeathDate:        "2020-04-15",
		DeathCalendar:    "lunar",
		DeathLeapMonth:   true,
		DeathDateApprox:  true,
		DeathTime:        "戌时",
		IsDeceased:       true,
		Address:          "上海市徐汇区",
		AddressLat:       &lat,
		AddressLng:       &lng,
		NativePlace:      "江苏苏州",
		BirthPlace:       "上海",
		DeathPlace:       "上海",
		BurialPlace:      "苏州东山",
		RankInFamily:     "长子",
		GenerationName:   "士",
		Branch:           "长房",
		GenerationNumber: &gen,
		Occupation:       "工程师",
		Education:        "大学",
		Title:            "高级工程师",
		Achievements:     "主持桥梁设计",
		Bio:              "一生勤勉。",
		Notes:            "口述补充",
		Phone:            "13800138000",
		Wechat:           "wx_zhangsan",
		Email:            "zs@example.com",
		Tags:             []string{" 入赘 ", "承祧", "入赘", ""},
		X:                12,
		Y:                34,
	}
	p, err := s.CreatePerson(ctx, cid, in)
	if err != nil {
		t.Fatal(err)
	}
	if p.Name != "张三" || p.GenealogyName == nil || *p.GenealogyName != "士珍" ||
		p.AddressLat == nil || *p.AddressLat != lat || p.AddressLng == nil || *p.AddressLng != lng ||
		p.GenerationNumber == nil || *p.GenerationNumber != 18 ||
		p.DeathCalendar != "lunar" || !p.DeathLeapMonth || !p.DeathDateApprox || p.DeathTime == nil || *p.DeathTime != "戌时" ||
		!p.BirthDateApprox || p.BirthTime == nil || *p.BirthTime != "辰时" {
		t.Fatalf("profile fields lost on create: %+v", p)
	}
	if len(p.Tags) != 2 || p.Tags[0] != "入赘" || p.Tags[1] != "承祧" {
		t.Fatalf("tags not normalized: %#v", p.Tags)
	}

	got, err := s.GetPerson(ctx, cid, p.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.Bio == nil || *got.Bio != "一生勤勉。" || got.Email == nil || *got.Email != "zs@example.com" ||
		got.AddressLat == nil || *got.AddressLat != lat || got.GenerationNumber == nil || *got.GenerationNumber != 18 ||
		len(got.Tags) != 2 {
		t.Fatalf("profile fields lost on read: %+v", got)
	}

	// Clearing deceased must clear death metadata and coordinates can be cleared.
	cleared, err := s.UpdatePerson(ctx, cid, p.ID, model.PersonInput{
		Name: "张三", Gender: "male", IsDeceased: false,
		DeathDate: "", DeathCalendar: "lunar", DeathLeapMonth: false,
		DeathDateApprox: true, DeathTime: "戌时",
		AddressLat: &lat, AddressLng: &lng, GenerationNumber: &gen,
		Tags: []string{"侨居"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if cleared.IsDeceased || cleared.DeathDate != nil || cleared.DeathCalendar != "solar" ||
		cleared.DeathLeapMonth || cleared.DeathDateApprox || cleared.DeathTime != nil {
		t.Fatalf("death fields not cleared: %+v", cleared)
	}
	if len(cleared.Tags) != 1 || cleared.Tags[0] != "侨居" {
		t.Fatalf("tags update failed: %#v", cleared.Tags)
	}
	cleared, err = s.UpdatePerson(ctx, cid, p.ID, model.PersonInput{Name: "张三", Gender: "male"})
	if err != nil {
		t.Fatal(err)
	}
	if cleared.AddressLat != nil || cleared.AddressLng != nil || cleared.GenerationNumber != nil || len(cleared.Tags) != 0 {
		t.Fatalf("optional fields not cleared: %+v", cleared)
	}

	tooManyTags := make([]string, 31)
	for i := range tooManyTags {
		tooManyTags[i] = strings.Repeat("标", 1) + string(rune('A'+i))
	}
	bad := []model.PersonInput{
		{Name: "A", AddressLat: &lat},
		{Name: "A", AddressLng: &lng},
		{Name: "A", AddressLat: floatPtr(90.1), AddressLng: &lng},
		{Name: "A", AddressLat: floatPtr(-90.1), AddressLng: &lng},
		{Name: "A", AddressLat: &lat, AddressLng: floatPtr(180.1)},
		{Name: "A", AddressLat: &lat, AddressLng: floatPtr(-180.1)},
		{Name: "A", AddressLat: floatPtr(math.NaN()), AddressLng: &lng},
		{Name: "A", AddressLat: &lat, AddressLng: floatPtr(math.Inf(1))},
		{Name: "A", GenerationNumber: intPtr(0)},
		{Name: "A", GenerationNumber: intPtr(1000)},
		{Name: "A", Tags: []string{strings.Repeat("长", 31)}},
		{Name: "A", Tags: tooManyTags},
		{Name: "A", Address: strings.Repeat("址", 256)},
		{Name: "A", BirthDate: "1990", BirthCalendar: "solar", BirthLeapMonth: true},
		{Name: "A", DeathDate: "2020", DeathCalendar: "solar", DeathLeapMonth: true},
		{Name: "A", DeathCalendar: "lunar", DeathLeapMonth: true},
		{Name: "A", BirthCalendar: "lunar", BirthLeapMonth: true},
		{Name: "A", DeathDate: "2027-01-01"},
		{Name: "A", DeathDate: "2027-01-01", DeathCalendar: "lunar"},
		{Name: "A", BirthDate: "1990-05-06", BirthCalendar: "lunar", DeathDate: "1989-12-01", DeathCalendar: "lunar"},
		{Name: "A", BirthDate: "2099-01-01"},
	}
	for i, in := range bad {
		if _, err := s.CreatePerson(ctx, cid, in); err == nil {
			t.Fatalf("bad case %d should fail: %+v", i, in)
		}
	}

	future, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "未来死亡", DeathDate: "2027-01-01", DeathCalendar: "lunar",
	})
	if err == nil || future != nil || !strings.Contains(err.Error(), "死亡日期不能晚于今天") {
		t.Fatalf("lunar future death should report custom message, got %v", err)
	}

	// Birth/death metadata is dropped when its date is absent.
	noDates, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "无日期", IsDeceased: true, BirthDateApprox: true, BirthTime: "卯时",
		DeathDateApprox: true, DeathTime: "丑时",
	})
	if err != nil {
		t.Fatal(err)
	}
	if noDates.BirthDateApprox || noDates.BirthTime != nil || noDates.DeathDateApprox || noDates.DeathTime != nil {
		t.Fatalf("date metadata should be cleared without dates: %+v", noDates)
	}

	approx, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "约数", BirthDate: "1930", BirthDateApprox: true, BirthTime: "午时",
		DeathDate: "1990", DeathDateApprox: true, DeathTime: "亥时",
	})
	if err != nil {
		t.Fatal(err)
	}
	if !approx.BirthDateApprox || approx.BirthTime == nil || *approx.BirthTime != "午时" ||
		!approx.DeathDateApprox || approx.DeathTime == nil || *approx.DeathTime != "亥时" {
		t.Fatalf("approx/time should be preserved with dates: %+v", approx)
	}
}

func TestRelationshipExtensionTypesAndOrders(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)
	mk := func(name, gender string) *model.Person { return mustPerson(t, s, ctx, cid, name, gender) }

	father, stepFather, mother, other, child, spouseA, spouseB :=
		mk("父", "male"), mk("继父", "male"), mk("母", "female"), mk("另一人", "male"),
		mk("子", "male"), mk("配偶甲", "female"), mk("配偶乙", "female")

	// Spouse order roundtrip and validation.
	sp, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: spouseA.ID, ToPersonID: spouseB.ID, SpouseOrder: intPtr(2),
	})
	if err != nil {
		t.Fatal(err)
	}
	if sp.SpouseOrder == nil || *sp.SpouseOrder != 2 {
		t.Fatalf("spouse order not saved: %+v", sp)
	}
	sp, err = s.UpdateRelationship(ctx, cid, sp.ID, model.RelationshipUpdateInput{SpouseOrder: intPtr(1)})
	if err != nil || sp.SpouseOrder == nil || *sp.SpouseOrder != 1 {
		t.Fatalf("spouse order update failed: %+v %v", sp, err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: spouseA.ID, ToPersonID: spouseB.ID,
	}); err == nil {
		t.Fatal("duplicate spouse should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: spouseA.ID, ToPersonID: mother.ID, ChildOrder: intPtr(1),
	}); err == nil {
		t.Fatal("spouse with child order should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: spouseA.ID, ToPersonID: mother.ID, ParentType: "step",
	}); err == nil {
		t.Fatal("spouse with parent type should fail")
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: spouseA.ID, ToPersonID: mother.ID, SpouseOrder: intPtr(0),
	}); err == nil {
		t.Fatal("spouse order 0 should fail")
	}

	// Parent types step/foster/heir and child order.
	stepRel, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: stepFather.ID, ToPersonID: child.ID,
		ParentType: "step", ParentRole: "father", ChildOrder: intPtr(3),
	})
	if err != nil {
		t.Fatal(err)
	}
	if stepRel.ParentType == nil || *stepRel.ParentType != "step" || stepRel.ChildOrder == nil || *stepRel.ChildOrder != 3 {
		t.Fatalf("step relation fields unexpected: %+v", stepRel)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: father.ID, ToPersonID: child.ID,
		ParentType: "step", ParentRole: "father",
	}); err == nil || !strings.Contains(err.Error(), "继父") {
		t.Fatalf("duplicate step father should report role conflict, got %v", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: mother.ID, ToPersonID: child.ID,
		ParentType: "foster", ParentRole: "mother",
	}); err != nil {
		t.Fatalf("different parent type should be allowed: %v", err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: other.ID, ToPersonID: child.ID,
		ParentType: "heir", ParentRole: "father",
	}); err != nil {
		t.Fatalf("heir relation should be allowed: %v", err)
	}
	bio, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: spouseA.ID, ToPersonID: child.ID,
		ParentType: "", ParentRole: "mother", ChildOrder: intPtr(1),
	})
	if err != nil || bio.ParentType == nil || *bio.ParentType != "biological" || bio.ChildOrder == nil || *bio.ChildOrder != 1 {
		t.Fatalf("biological default unexpected: %+v %v", bio, err)
	}

	// Validation errors.
	invalid := []model.RelationshipInput{
		{Type: "parent_child", FromPersonID: father.ID, ToPersonID: mk("循环甲", "male").ID, ParentType: "guardian", ParentRole: "father"},
		{Type: "parent_child", FromPersonID: father.ID, ToPersonID: mk("无角色", "male").ID, ParentType: "step"},
		{Type: "parent_child", FromPersonID: father.ID, ToPersonID: mk("排行零", "male").ID, ParentType: "step", ParentRole: "father", ChildOrder: intPtr(0)},
		{Type: "parent_child", FromPersonID: father.ID, ToPersonID: mk("排行大", "male").ID, ParentType: "step", ParentRole: "father", ChildOrder: intPtr(1000)},
		{Type: "parent_child", FromPersonID: father.ID, ToPersonID: mk("配偶序", "male").ID, ParentType: "step", ParentRole: "father", SpouseOrder: intPtr(1)},
		{Type: "parent_child", FromPersonID: father.ID, ToPersonID: mk("婚期", "male").ID, ParentType: "step", ParentRole: "father", MarriageDate: "1990"},
	}
	for i, in := range invalid {
		if _, err := s.CreateRelationship(ctx, cid, in); err == nil {
			t.Fatalf("invalid relationship %d should fail: %+v", i, in)
		}
	}

	// Updating parent type and clearing order.
	updated, err := s.UpdateRelationship(ctx, cid, stepRel.ID, model.RelationshipUpdateInput{
		ParentType: "foster", ParentRole: "father", ChildOrder: nil,
	})
	if err != nil || updated.ParentType == nil || *updated.ParentType != "foster" || updated.ChildOrder != nil {
		t.Fatalf("update parent type failed: %+v %v", updated, err)
	}
	if _, err := s.UpdateRelationship(ctx, cid, stepRel.ID, model.RelationshipUpdateInput{
		ParentType: "foster", ParentRole: "father", SpouseOrder: intPtr(1),
	}); err == nil {
		t.Fatal("parent_child update with spouse order should fail")
	}
	if _, err := s.UpdateRelationship(ctx, cid, sp.ID, model.RelationshipUpdateInput{
		SpouseOrder: intPtr(1), ChildOrder: intPtr(1),
	}); err == nil {
		t.Fatal("spouse update with child order should fail")
	}
}

func TestRecordsServiceCRUDAndValidation(t *testing.T) {
	s := newFixedNowService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)
	p := mustPerson(t, s, ctx, cid, "记录人物", "female")

	// Events.
	ev, err := s.CreateEvent(ctx, cid, p.ID, model.PersonEventInput{
		Type: "migration", Title: " 迁居上海 ", EventDate: "1990-05", Location: " 上海 ", Description: " 工作调动 ",
	})
	if err != nil {
		t.Fatal(err)
	}
	if ev.Title != "迁居上海" || ev.Location == nil || *ev.Location != "上海" ||
		ev.Description == nil || *ev.Description != "工作调动" || ev.EventDate == nil || *ev.EventDate != "1990-05" {
		t.Fatalf("event normalization failed: %+v", ev)
	}
	ev, err = s.UpdateEvent(ctx, cid, ev.ID, model.PersonEventInput{
		Type: "marriage", Title: "结婚", EventDate: "1960", Location: "", Description: "",
	})
	if err != nil || ev.Type != "marriage" || ev.Title != "结婚" || ev.Location != nil || ev.Description != nil {
		t.Fatalf("event update failed: %+v %v", ev, err)
	}
	for i, in := range []model.PersonEventInput{
		{Type: "unknown", Title: "x"},
		{Type: "other", Title: "  "},
		{Type: "other", Title: strings.Repeat("标", 101)},
		{Type: "other", Title: "x", EventDate: "2099"},
		{Type: "other", Title: "x", EventDate: "1990-13"},
	} {
		if _, err := s.CreateEvent(ctx, cid, p.ID, in); err == nil {
			t.Fatalf("invalid event %d should fail: %+v", i, in)
		}
	}
	if _, err := s.CreateEvent(ctx, cid, "missing", model.PersonEventInput{Title: "x"}); err == nil {
		t.Fatal("event for missing person should fail")
	}

	// Sources.
	src, err := s.CreateSource(ctx, cid, p.ID, model.PersonSourceInput{
		Title: " 光绪族谱 ", Provider: " 族中长辈 ",
	})
	if err != nil {
		t.Fatal(err)
	}
	if src.SourceType != "other" || src.Reliability != "medium" || src.Title != "光绪族谱" ||
		src.Provider == nil || *src.Provider != "族中长辈" {
		t.Fatalf("source defaults/normalization failed: %+v", src)
	}
	src, err = s.UpdateSource(ctx, cid, src.ID, model.PersonSourceInput{
		SourceType: "genealogy", Title: "族谱卷三", Reliability: "high",
	})
	if err != nil || src.SourceType != "genealogy" || src.Reliability != "high" {
		t.Fatalf("source update failed: %+v %v", src, err)
	}
	for i, in := range []model.PersonSourceInput{
		{SourceType: "bad", Title: "x"},
		{SourceType: "oral", Title: " "},
		{SourceType: "oral", Title: "x", Reliability: "certain"},
		{SourceType: "oral", Title: "x", Description: strings.Repeat("述", 2001)},
	} {
		if _, err := s.CreateSource(ctx, cid, p.ID, in); err == nil {
			t.Fatalf("invalid source %d should fail: %+v", i, in)
		}
	}

	// Media.
	m, err := s.CreateMedia(ctx, cid, p.ID, model.PersonMediaInput{
		MediaType: "image", Title: " 墓碑 ", URL: "/uploads/abc.jpg",
		FileName: "tomb.jpg", MimeType: "image/jpeg", SizeBytes: 1234,
	})
	if err != nil || m.Title == nil || *m.Title != "墓碑" || m.SizeBytes != 1234 {
		t.Fatalf("media create failed: %+v %v", m, err)
	}
	m, err = s.UpdateMediaTitle(ctx, cid, m.ID, " 新标题 ")
	if err != nil || m.Title == nil || *m.Title != "新标题" {
		t.Fatalf("media rename failed: %+v %v", m, err)
	}
	emptyTitle, err := s.UpdateMediaTitle(ctx, cid, m.ID, "  ")
	if err != nil || emptyTitle.Title != nil {
		t.Fatalf("empty media title should clear: %+v %v", emptyTitle, err)
	}
	for i, in := range []model.PersonMediaInput{
		{MediaType: "video", URL: "/uploads/a.mp4"},
		{MediaType: "image", URL: "https://example.com/a.png"},
		{MediaType: "image", URL: "/uploads/../secret"},
		{MediaType: "image", URL: "/uploads/a.jpg", SizeBytes: -1},
		{MediaType: "image", URL: "/uploads/a.jpg", Title: strings.Repeat("标", 101)},
	} {
		if _, err := s.CreateMedia(ctx, cid, p.ID, in); err == nil {
			t.Fatalf("invalid media %d should fail: %+v", i, in)
		}
	}

	// Graph includes records and delete cascades.
	graph, err := s.GetGraph(ctx, cid)
	if err != nil {
		t.Fatal(err)
	}
	if len(graph.Events) != 1 || len(graph.Sources) != 1 || len(graph.Media) != 1 {
		t.Fatalf("graph records unexpected: %+v", graph)
	}
	deleted, err := s.DeleteMedia(ctx, cid, m.ID)
	if err != nil || deleted.ID != m.ID {
		t.Fatalf("delete media failed: %+v %v", deleted, err)
	}
	if err := s.DeleteSource(ctx, cid, src.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteEvent(ctx, cid, ev.ID); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteEvent(ctx, cid, ev.ID); err == nil {
		t.Fatal("deleting missing event should fail")
	}

	// New records cascade when person is deleted.
	if _, err := s.CreateEvent(ctx, cid, p.ID, model.PersonEventInput{Type: "honor", Title: "获奖"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateSource(ctx, cid, p.ID, model.PersonSourceInput{SourceType: "oral", Title: "口述"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateMedia(ctx, cid, p.ID, model.PersonMediaInput{MediaType: "document", URL: "/uploads/a.pdf"}); err != nil {
		t.Fatal(err)
	}
	if err := s.DeletePerson(ctx, cid, p.ID); err != nil {
		t.Fatal(err)
	}
	graph, err = s.GetGraph(ctx, cid)
	if err != nil {
		t.Fatal(err)
	}
	if len(graph.Persons) != 0 || len(graph.Events) != 0 || len(graph.Sources) != 0 || len(graph.Media) != 0 {
		t.Fatalf("records should cascade on person delete: %+v", graph)
	}
}
