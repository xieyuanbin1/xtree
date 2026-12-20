package service

import (
	"context"
	"path/filepath"
	"strings"
	"testing"
	"time"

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
	if p.BirthCalendar != "solar" || p.BirthLeapMonth {
		t.Fatalf("default birth calendar fields unexpected: %+v", p)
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

func newFixedNowService(t *testing.T) *Service {
	t.Helper()
	s := newTestService(t)
	s.now = func() time.Time { return time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC) }
	return s
}

func TestCreateUpdatePersonBirthCalendar(t *testing.T) {
	s := newFixedNowService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)

	p, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "农历闰月", BirthDate: "2020-04-01", BirthCalendar: " lunar ", BirthLeapMonth: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if p.BirthDate == nil || *p.BirthDate != "2020-04-01" || p.BirthCalendar != "lunar" || !p.BirthLeapMonth {
		t.Fatalf("unexpected lunar person: %+v", p)
	}
	got, err := s.GetPerson(ctx, cid, p.ID)
	if err != nil || got.BirthCalendar != "lunar" || !got.BirthLeapMonth ||
		got.BirthDate == nil || *got.BirthDate != "2020-04-01" {
		t.Fatalf("lunar person roundtrip failed: %+v %v", got, err)
	}

	// 三档精度：年、年月、完整日期，以及空日期。
	for _, in := range []model.PersonInput{
		{Name: "农历年", BirthDate: "1990", BirthCalendar: "lunar"},
		{Name: "农历月", BirthDate: "1990-05", BirthCalendar: "lunar"},
		{Name: "农历闰月精度", BirthDate: "2020-04", BirthCalendar: "lunar", BirthLeapMonth: true},
		{Name: "农历空日期", BirthCalendar: "lunar"},
	} {
		if _, err := s.CreatePerson(ctx, cid, in); err != nil {
			t.Fatalf("create %s failed: %v", in.Name, err)
		}
	}

	created, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "待更新", BirthDate: "1990-06-30",
	})
	if err != nil {
		t.Fatal(err)
	}
	updated, err := s.UpdatePerson(ctx, cid, created.ID, model.PersonInput{
		Name: "待更新", BirthDate: "1990-05-08", BirthCalendar: "lunar", BirthLeapMonth: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if updated.BirthCalendar != "lunar" || !updated.BirthLeapMonth ||
		updated.BirthDate == nil || *updated.BirthDate != "1990-05-08" {
		t.Fatalf("update to lunar failed: %+v", updated)
	}
	graph, err := s.GetGraph(ctx, cid)
	if err != nil {
		t.Fatal(err)
	}
	foundLunar := false
	for _, gp := range graph.Persons {
		if gp.ID == p.ID {
			foundLunar = gp.BirthCalendar == "lunar" && gp.BirthLeapMonth
		}
		if gp.ID == updated.ID {
			if gp.BirthCalendar != "lunar" || !gp.BirthLeapMonth {
				t.Fatalf("graph did not preserve updated lunar fields: %+v", gp)
			}
		}
	}
	if !foundLunar {
		t.Fatalf("graph did not preserve lunar fields: %+v", graph.Persons)
	}

	// 农历日精度换算为公历后比较死亡日期；同日允许，早于允许边界。
	if _, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "同日", BirthDate: "2020-04-01", BirthCalendar: "lunar", BirthLeapMonth: true, DeathDate: "2020-05-23",
	}); err != nil {
		t.Fatalf("death same as converted solar birth should be allowed: %v", err)
	}
	// 年/月精度不做跨历法先后拒绝。
	if _, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "精度年", BirthDate: "2020", BirthCalendar: "lunar", DeathDate: "2019",
	}); err != nil {
		t.Fatalf("lunar year precision should skip cross-calendar death order check: %v", err)
	}
	if _, err := s.CreatePerson(ctx, cid, model.PersonInput{
		Name: "精度月", BirthDate: "2020-04", BirthCalendar: "lunar", DeathDate: "2019",
	}); err != nil {
		t.Fatalf("lunar month precision should skip cross-calendar death order check: %v", err)
	}
}

func TestCreateUpdatePersonBirthCalendarValidation(t *testing.T) {
	s := newFixedNowService(t)
	ctx := context.Background()
	cid := defaultCanvasID(t, s)

	bad := []struct {
		name string
		in   model.PersonInput
		want string
	}{
		{"invalid calendar", model.PersonInput{Name: "A", BirthCalendar: "mars"}, "出生历法不合法"},
		{"solar leap month", model.PersonInput{Name: "A", BirthCalendar: "solar", BirthLeapMonth: true}, "公历生日不能设置闰月"},
		{"lunar empty leap", model.PersonInput{Name: "A", BirthCalendar: "lunar", BirthLeapMonth: true}, "未填写出生日期时不能设置闰月"},
		{"lunar leap year precision", model.PersonInput{Name: "A", BirthDate: "2020", BirthCalendar: "lunar", BirthLeapMonth: true}, "农历闰月仅支持月或日精度"},
		{"lunar nonexistent leap", model.PersonInput{Name: "A", BirthDate: "2024-04-01", BirthCalendar: "lunar", BirthLeapMonth: true}, "该年没有闰四月"},
		{"lunar small month day 30", model.PersonInput{Name: "A", BirthDate: "2024-01-30", BirthCalendar: "lunar"}, "农历该月没有三十日"},
		{"lunar future", model.PersonInput{Name: "A", BirthDate: "2027-01-01", BirthCalendar: "lunar"}, "出生日期不能晚于今天"},
		{"lunar bad format", model.PersonInput{Name: "A", BirthDate: "2020/01", BirthCalendar: "lunar"}, "农历日期格式不正确"},
		{"lunar bad month", model.PersonInput{Name: "A", BirthDate: "2020-13", BirthCalendar: "lunar"}, "农历月份不合法"},
		{"lunar out of range", model.PersonInput{Name: "A", BirthDate: "0000", BirthCalendar: "lunar"}, "超出支持范围"},
		{"lunar death before birth", model.PersonInput{Name: "A", BirthDate: "2020-04-01", BirthCalendar: "lunar", BirthLeapMonth: true, DeathDate: "2020-05-22"}, "死亡日期不能早于出生日期"},
		{"solar death before birth", model.PersonInput{Name: "A", BirthDate: "2000-02-01", DeathDate: "2000-01-31"}, "死亡日期不能早于出生日期"},
	}
	for _, c := range bad {
		_, err := s.CreatePerson(ctx, cid, c.in)
		if err == nil || !strings.Contains(err.Error(), c.want) {
			t.Fatalf("%s: error = %v; want containing %q", c.name, err, c.want)
		}
	}

	// 更新路径同样校验并保留原数据。
	created, err := s.CreatePerson(ctx, cid, model.PersonInput{Name: "保留", BirthDate: "1990-01-01"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.UpdatePerson(ctx, cid, created.ID, model.PersonInput{
		Name: "保留", BirthDate: "2024-01-30", BirthCalendar: "lunar",
	}); err == nil || !strings.Contains(err.Error(), "没有三十日") {
		t.Fatalf("update invalid lunar date error = %v", err)
	}
	got, err := s.GetPerson(ctx, cid, created.ID)
	if err != nil || got.BirthDate == nil || *got.BirthDate != "1990-01-01" || got.BirthCalendar != "solar" {
		t.Fatalf("failed update should not change person: %+v %v", got, err)
	}
}
