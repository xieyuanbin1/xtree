package service

import (
	"context"
	"strings"
	"testing"

	"xtree/backend/internal/model"
)

func TestExportImportCanvasRoundtrip(t *testing.T) {
	s := newFixedNowService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)

	lat, lng, gen := 31.2304, 121.4737, 18
	p1, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name:             "张三",
		Gender:           "male",
		AvatarURL:        "/uploads/avatar.png",
		GenealogyName:    "士珍",
		CourtesyName:     "字伯元",
		Aliases:          "三娃",
		BirthDate:        "2020-04-15",
		BirthCalendar:    "lunar",
		BirthLeapMonth:   true,
		BirthDateApprox:  true,
		BirthTime:        "辰时",
		DeathDate:        "2024-01-01",
		DeathCalendar:    "solar",
		DeathDateApprox:  true,
		DeathTime:        "戌时",
		IsDeceased:       true,
		Address:          "上海市黄浦区",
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
		Phone:            "13800000000",
		Wechat:           "wx_test",
		Email:            "test@example.com",
		Tags:             []string{"入赘", "承祧"},
		X:                12,
		Y:                34,
	})
	if err != nil {
		t.Fatal(err)
	}
	p2, err := s.CreatePerson(ctx, cid, model.PersonInput{Name: "李四", Gender: "female", X: -50, Y: 80})
	if err != nil {
		t.Fatal(err)
	}
	p3, err := s.CreatePerson(ctx, cid, model.PersonInput{Name: "张小明", Gender: "male", X: 100, Y: 200})
	if err != nil {
		t.Fatal(err)
	}

	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "spouse", FromPersonID: p1.ID, ToPersonID: p2.ID,
		MarriageDate: "2001-05-01", DivorceDate: "2010-06-01", SpouseOrder: intPtr(1),
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: p1.ID, ToPersonID: p3.ID,
		ParentType: "step", ParentRole: "father", ChildOrder: intPtr(2),
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateRelationship(ctx, cid, model.RelationshipInput{
		Type: "parent_child", FromPersonID: p2.ID, ToPersonID: p3.ID,
		ParentType: "biological", ParentRole: "mother",
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateEvent(ctx, cid, p1.ID, model.PersonEventInput{
		Type: "migration", Title: "迁居上海", EventDate: "2000-01", Location: "上海", Description: "工作调动",
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateSource(ctx, cid, p1.ID, model.PersonSourceInput{
		SourceType: "oral", Title: "长辈口述", Provider: "张父", Reliability: "high", Description: "多次确认",
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateMedia(ctx, cid, p1.ID, model.PersonMediaInput{
		MediaType: "image", Title: "旧照", URL: "/uploads/photo.png", FileName: "photo.png", MimeType: "image/png", SizeBytes: 1234,
	}); err != nil {
		t.Fatal(err)
	}

	doc, err := s.ExportCanvas(ctx, cid)
	if err != nil {
		t.Fatal(err)
	}
	if doc.Format != model.ExportFormat || doc.Version != model.ExportVersion || doc.ExportedAt == "" {
		t.Fatalf("unexpected export header: %+v", doc)
	}
	if len(doc.Canvases) != 1 || doc.Canvases[0].Name != "我的画布" {
		t.Fatalf("unexpected exported canvases: %+v", doc.Canvases)
	}
	ce := doc.Canvases[0]
	if len(ce.Persons) != 3 || len(ce.Relationships) != 3 || len(ce.Events) != 1 || len(ce.Sources) != 1 || len(ce.Media) != 1 {
		t.Fatalf("unexpected exported counts: persons=%d rels=%d events=%d sources=%d media=%d",
			len(ce.Persons), len(ce.Relationships), len(ce.Events), len(ce.Sources), len(ce.Media))
	}

	result, err := s.ImportCanvases(ctx, doc)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Canvases) != 1 {
		t.Fatalf("expected 1 imported canvas, got %d", len(result.Canvases))
	}
	imported := result.Canvases[0]
	if imported.ID == cid {
		t.Fatal("import must create a new canvas ID")
	}
	if imported.Name != "我的画布（导入）" {
		t.Fatalf("expected duplicate name suffix, got %q", imported.Name)
	}
	if result.PersonCount != 3 || result.RelationshipCount != 3 || result.EventCount != 1 || result.SourceCount != 1 || result.MediaCount != 1 {
		t.Fatalf("unexpected import counts: %+v", result)
	}

	graph, err := s.GetGraph(ctx, imported.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(graph.Persons) != 3 || len(graph.Relationships) != 3 || len(graph.Events) != 1 || len(graph.Sources) != 1 || len(graph.Media) != 1 {
		t.Fatalf("unexpected imported graph counts: %+v", graph)
	}
	byName := map[string]model.Person{}
	newIDs := map[string]bool{}
	for _, p := range graph.Persons {
		byName[p.Name] = p
		newIDs[p.ID] = true
		if p.ID == p1.ID || p.ID == p2.ID || p.ID == p3.ID {
			t.Fatalf("imported person reused old ID: %s", p.ID)
		}
	}
	got := byName["张三"]
	if got.CanvasID != imported.ID || got.AvatarURL == nil || *got.AvatarURL != "/uploads/avatar.png" ||
		strValue(got.GenealogyName) != "士珍" || strValue(got.CourtesyName) != "字伯元" || strValue(got.Aliases) != "三娃" ||
		strValue(got.BirthDate) != "2020-04-15" || got.BirthCalendar != "lunar" || !got.BirthLeapMonth || !got.BirthDateApprox ||
		strValue(got.BirthTime) != "辰时" || strValue(got.DeathDate) != "2024-01-01" || !got.IsDeceased || !got.DeathDateApprox ||
		strValue(got.DeathTime) != "戌时" || strValue(got.Address) != "上海市黄浦区" ||
		got.AddressLat == nil || *got.AddressLat != lat || got.AddressLng == nil || *got.AddressLng != lng ||
		strValue(got.NativePlace) != "江苏苏州" || strValue(got.BirthPlace) != "上海" || strValue(got.DeathPlace) != "上海" ||
		strValue(got.BurialPlace) != "苏州东山" || strValue(got.RankInFamily) != "长子" || strValue(got.GenerationName) != "士" ||
		strValue(got.Branch) != "长房" || got.GenerationNumber == nil || *got.GenerationNumber != gen ||
		strValue(got.Occupation) != "工程师" || strValue(got.Education) != "大学" || strValue(got.Title) != "高级工程师" ||
		strValue(got.Achievements) != "主持桥梁设计" || strValue(got.Bio) != "一生勤勉。" || strValue(got.Notes) != "口述补充" ||
		strValue(got.Phone) != "13800000000" || strValue(got.Wechat) != "wx_test" || strValue(got.Email) != "test@example.com" ||
		len(got.Tags) != 2 || got.Tags[0] != "入赘" || got.Tags[1] != "承祧" || got.X != 12 || got.Y != 34 {
		t.Fatalf("imported person fields mismatch: %+v", got)
	}
	if byName["李四"].X != -50 || byName["李四"].Y != 80 || byName["张小明"].X != 100 || byName["张小明"].Y != 200 {
		t.Fatalf("coordinates not preserved: %+v", byName)
	}

	foundSpouse, foundStep, foundMother := false, false, false
	for _, r := range graph.Relationships {
		if !newIDs[r.FromPersonID] || !newIDs[r.ToPersonID] {
			t.Fatalf("relationship references non-imported person: %+v", r)
		}
		switch r.Type {
		case "spouse":
			if !r.IsDivorced || strValue(r.MarriageDate) != "2001-05-01" || strValue(r.DivorceDate) != "2010-06-01" ||
				r.SpouseOrder == nil || *r.SpouseOrder != 1 {
				t.Fatalf("spouse relationship mismatch: %+v", r)
			}
			foundSpouse = true
		case "parent_child":
			if strValue(r.ParentType) == "step" {
				if strValue(r.ParentRole) != "father" || r.ChildOrder == nil || *r.ChildOrder != 2 ||
					r.FromPersonID != byName["张三"].ID || r.ToPersonID != byName["张小明"].ID {
					t.Fatalf("step relationship mismatch: %+v", r)
				}
				foundStep = true
			} else if strValue(r.ParentType) == "biological" && strValue(r.ParentRole) == "mother" {
				foundMother = true
			}
		}
	}
	if !foundSpouse || !foundStep || !foundMother {
		t.Fatalf("relationship semantics not preserved: %+v", graph.Relationships)
	}
	if graph.Events[0].PersonID != got.ID || graph.Events[0].Title != "迁居上海" || strValue(graph.Events[0].EventDate) != "2000-01" ||
		strValue(graph.Events[0].Location) != "上海" || strValue(graph.Events[0].Description) != "工作调动" {
		t.Fatalf("event mismatch: %+v", graph.Events[0])
	}
	if graph.Sources[0].PersonID != got.ID || graph.Sources[0].SourceType != "oral" || graph.Sources[0].Title != "长辈口述" ||
		strValue(graph.Sources[0].Provider) != "张父" || graph.Sources[0].Reliability != "high" {
		t.Fatalf("source mismatch: %+v", graph.Sources[0])
	}
	if graph.Media[0].PersonID != got.ID || graph.Media[0].MediaType != "image" || strValue(graph.Media[0].Title) != "旧照" ||
		graph.Media[0].URL != "/uploads/photo.png" || strValue(graph.Media[0].FileName) != "photo.png" ||
		strValue(graph.Media[0].MimeType) != "image/png" || graph.Media[0].SizeBytes != 1234 {
		t.Fatalf("media mismatch: %+v", graph.Media[0])
	}

	// Original canvas remains untouched.
	orig, err := s.GetGraph(ctx, cid)
	if err != nil {
		t.Fatal(err)
	}
	if len(orig.Persons) != 3 {
		t.Fatalf("original canvas should keep 3 persons, got %d", len(orig.Persons))
	}
}

func TestExportAllAndUniqueImportNames(t *testing.T) {
	s := newFixedNowService(t)
	ctx := context.Background()

	a, err := s.CreateCanvas(ctx, "家谱A")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreatePerson(ctx, a.ID, model.PersonInput{Name: "甲"}); err != nil {
		t.Fatal(err)
	}
	b, err := s.CreateCanvas(ctx, "家谱B")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreatePerson(ctx, b.ID, model.PersonInput{Name: "乙"}); err != nil {
		t.Fatal(err)
	}

	doc, err := s.ExportAll(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(doc.Canvases) != 3 {
		t.Fatalf("expected 3 canvases (default + A + B), got %d", len(doc.Canvases))
	}
	result, err := s.ImportCanvases(ctx, doc)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Canvases) != 3 || result.PersonCount != 2 {
		t.Fatalf("unexpected import result: %+v", result)
	}
	names := map[string]bool{}
	for _, cv := range result.Canvases {
		names[cv.Name] = true
	}
	for _, want := range []string{"我的画布（导入）", "家谱A（导入）", "家谱B（导入）"} {
		if !names[want] {
			t.Fatalf("missing imported canvas name %q, got %v", want, names)
		}
	}

	// Importing the same document again keeps names unique.
	result2, err := s.ImportCanvases(ctx, doc)
	if err != nil {
		t.Fatal(err)
	}
	foundNumbered := false
	for _, cv := range result2.Canvases {
		if cv.Name == "家谱A（导入 2）" {
			foundNumbered = true
		}
	}
	if !foundNumbered {
		t.Fatalf("expected numbered imported name, got %+v", result2.Canvases)
	}

	// When the original canvas no longer exists, its name is preserved.
	if err := s.DeleteCanvas(ctx, a.ID); err != nil {
		t.Fatal(err)
	}
	oneCanvasDoc := &model.ExportDocument{
		Format:  model.ExportFormat,
		Version: model.ExportVersion,
		Canvases: []model.CanvasExport{{
			Name:    "家谱A",
			Persons: []model.Person{{ID: "old-1", Name: "丙"}},
		}},
	}
	result3, err := s.ImportCanvases(ctx, oneCanvasDoc)
	if err != nil {
		t.Fatal(err)
	}
	if result3.Canvases[0].Name != "家谱A" {
		t.Fatalf("expected original name when free, got %q", result3.Canvases[0].Name)
	}

	// Long duplicate names are truncated to fit the 50-rune limit.
	longDoc := &model.ExportDocument{
		Format:  model.ExportFormat,
		Version: model.ExportVersion,
		Canvases: []model.CanvasExport{{
			Name: strings.Repeat("家", 50),
		}},
	}
	if _, err := s.ImportCanvases(ctx, longDoc); err != nil {
		t.Fatal(err)
	}
	result4, err := s.ImportCanvases(ctx, longDoc)
	if err != nil {
		t.Fatal(err)
	}
	if got := result4.Canvases[0].Name; len([]rune(got)) > 50 || !strings.HasSuffix(got, "（导入）") {
		t.Fatalf("expected truncated suffixed name <=50 runes, got %q (%d)", got, len([]rune(got)))
	}
}

func TestImportValidationAndRollback(t *testing.T) {
	s := newFixedNowService(t)
	ctx := context.Background()

	validCanvas := func(name string) model.CanvasExport {
		return model.CanvasExport{
			Name:    name,
			Persons: []model.Person{{ID: "p1", Name: "甲"}, {ID: "p2", Name: "乙"}},
		}
	}

	countCanvases := func() int {
		t.Helper()
		list, err := s.ListCanvases(ctx)
		if err != nil {
			t.Fatal(err)
		}
		return len(list)
	}
	initial := countCanvases()

	if _, err := s.ImportCanvases(ctx, &model.ExportDocument{Format: "other", Version: 1, Canvases: []model.CanvasExport{validCanvas("A")}}); err == nil || !strings.Contains(err.Error(), "不是有效的 xtree 导出文件") {
		t.Fatalf("expected format error, got %v", err)
	}
	if _, err := s.ImportCanvases(ctx, &model.ExportDocument{Format: model.ExportFormat, Version: 99, Canvases: []model.CanvasExport{validCanvas("A")}}); err == nil || !strings.Contains(err.Error(), "不支持的导出文件版本") {
		t.Fatalf("expected version error, got %v", err)
	}
	if _, err := s.ImportCanvases(ctx, &model.ExportDocument{Format: model.ExportFormat, Version: 1}); err == nil || !strings.Contains(err.Error(), "没有画布数据") {
		t.Fatalf("expected empty error, got %v", err)
	}

	badCases := []struct {
		name string
		doc  *model.ExportDocument
		want string
	}{
		{
			name: "invalid person gender",
			doc: &model.ExportDocument{Format: model.ExportFormat, Version: 1, Canvases: []model.CanvasExport{{
				Name:    "坏人物",
				Persons: []model.Person{{ID: "p1", Name: "甲", Gender: "other"}},
			}}},
			want: "人物「甲」导入失败：性别值不合法",
		},
		{
			name: "invalid future birth date",
			doc: &model.ExportDocument{Format: model.ExportFormat, Version: 1, Canvases: []model.CanvasExport{{
				Name:    "坏日期",
				Persons: []model.Person{{ID: "p1", Name: "甲", BirthDate: strPtr("2030-01-01"), BirthCalendar: "solar"}},
			}}},
			want: "出生日期不能晚于今天",
		},
		{
			name: "duplicate person id",
			doc: &model.ExportDocument{Format: model.ExportFormat, Version: 1, Canvases: []model.CanvasExport{{
				Name:    "重复ID",
				Persons: []model.Person{{ID: "p1", Name: "甲"}, {ID: "p1", Name: "乙"}},
			}}},
			want: "人物 ID 重复",
		},
		{
			name: "relationship missing person",
			doc: &model.ExportDocument{Format: model.ExportFormat, Version: 1, Canvases: []model.CanvasExport{{
				Name:    "悬空关系",
				Persons: []model.Person{{ID: "p1", Name: "甲"}},
				Relationships: []model.Relationship{{
					Type: "spouse", FromPersonID: "p1", ToPersonID: "missing",
				}},
			}}},
			want: "关联的人物不存在",
		},
		{
			name: "duplicate parent role",
			doc: &model.ExportDocument{Format: model.ExportFormat, Version: 1, Canvases: []model.CanvasExport{{
				Name:    "重复角色",
				Persons: []model.Person{{ID: "p1", Name: "父一"}, {ID: "p2", Name: "父二"}, {ID: "c1", Name: "子"}},
				Relationships: []model.Relationship{
					{Type: "parent_child", FromPersonID: "p1", ToPersonID: "c1", ParentType: strPtr("biological"), ParentRole: strPtr("father")},
					{Type: "parent_child", FromPersonID: "p2", ToPersonID: "c1", ParentType: strPtr("biological"), ParentRole: strPtr("father")},
				},
			}}},
			want: "该子女已存在生父",
		},
		{
			name: "cycle",
			doc: &model.ExportDocument{Format: model.ExportFormat, Version: 1, Canvases: []model.CanvasExport{{
				Name:    "循环关系",
				Persons: []model.Person{{ID: "p1", Name: "甲"}, {ID: "p2", Name: "乙"}, {ID: "p3", Name: "丙"}},
				Relationships: []model.Relationship{
					{Type: "parent_child", FromPersonID: "p1", ToPersonID: "p2", ParentType: strPtr("biological"), ParentRole: strPtr("father")},
					{Type: "parent_child", FromPersonID: "p2", ToPersonID: "p3", ParentType: strPtr("biological"), ParentRole: strPtr("father")},
					{Type: "parent_child", FromPersonID: "p3", ToPersonID: "p1", ParentType: strPtr("biological"), ParentRole: strPtr("father")},
				},
			}}},
			want: "不能建立循环的亲子关系",
		},
		{
			name: "second canvas invalid rolls back first",
			doc: &model.ExportDocument{Format: model.ExportFormat, Version: 1, Canvases: []model.CanvasExport{
				validCanvas("先导入的正常画布"),
				{Name: "后导入的坏画布", Persons: []model.Person{{ID: "x", Name: "坏", Gender: "bad"}}},
			}},
			want: "后导入的坏画布",
		},
	}
	for _, tc := range badCases {
		t.Run(tc.name, func(t *testing.T) {
			before := countCanvases()
			_, err := s.ImportCanvases(ctx, tc.doc)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("expected error containing %q, got %v", tc.want, err)
			}
			if after := countCanvases(); after != before {
				t.Fatalf("rollback failed: canvas count %d -> %d", before, after)
			}
		})
	}
	if after := countCanvases(); after != initial {
		t.Fatalf("canvas count changed after failed imports: %d -> %d", initial, after)
	}

	// A failed import must not leave any person behind in a new canvas.
	list, err := s.ListCanvases(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, cv := range list {
		if strings.Contains(cv.Name, "坏") || strings.Contains(cv.Name, "先导入") {
			t.Fatalf("rolled-back canvas leaked: %+v", cv)
		}
	}
}

func strPtr(v string) *string { return &v }
