package service

import (
	"context"
	"errors"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/dateutil"
	"xtree/backend/internal/lunarutil"
	"xtree/backend/internal/model"
	"xtree/backend/internal/store"
)

func textPtr(raw, field string, max int) (*string, error) {
	trimmed := strings.TrimSpace(raw)
	if utf8.RuneCountInString(trimmed) > max {
		return nil, apperr.BadRequest("%s不能超过%d个字符", field, max)
	}
	return trimPtr(trimmed), nil
}

func normalizeTags(raw []string) ([]string, error) {
	out := []string{}
	seen := map[string]bool{}
	for _, item := range raw {
		tag := strings.TrimSpace(item)
		if tag == "" {
			continue
		}
		if utf8.RuneCountInString(tag) > 30 {
			return nil, apperr.BadRequest("单个标签不能超过30个字符")
		}
		if seen[tag] {
			continue
		}
		if len(out) >= 30 {
			return nil, apperr.BadRequest("标签最多填写30个")
		}
		seen[tag] = true
		out = append(out, tag)
	}
	return out, nil
}

func validateAddressCoords(lat, lng *float64) error {
	if lat == nil && lng == nil {
		return nil
	}
	if lat == nil || lng == nil {
		return apperr.BadRequest("请同时填写住址经纬度")
	}
	if math.IsNaN(*lat) || math.IsNaN(*lng) || math.IsInf(*lat, 0) || math.IsInf(*lng, 0) {
		return apperr.BadRequest("住址经纬度不合法")
	}
	if *lat < -90 || *lat > 90 {
		return apperr.BadRequest("纬度范围应为 -90 到 90")
	}
	if *lng < -180 || *lng > 180 {
		return apperr.BadRequest("经度范围应为 -180 到 180")
	}
	return nil
}

func (s *Service) normalizePersonInput(in model.PersonInput) (*model.Person, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" || utf8.RuneCountInString(name) > 50 {
		return nil, apperr.BadRequest("请输入姓名（1-50个字符）")
	}

	gender := strings.TrimSpace(in.Gender)
	if gender == "" {
		gender = "unknown"
	}
	switch gender {
	case "male", "female", "unknown":
	default:
		return nil, apperr.BadRequest("性别值不合法")
	}

	avatarRaw := strings.TrimSpace(in.AvatarURL)
	if utf8.RuneCountInString(avatarRaw) > 255 {
		return nil, apperr.BadRequest("头像地址不能超过255个字符")
	}
	addressRaw := strings.TrimSpace(in.Address)
	if utf8.RuneCountInString(addressRaw) > 255 {
		return nil, apperr.BadRequest("地址不能超过255个字符")
	}
	occupationRaw := strings.TrimSpace(in.Occupation)
	if utf8.RuneCountInString(occupationRaw) > 100 {
		return nil, apperr.BadRequest("工作单位不能超过100个字符")
	}
	if err := validateAddressCoords(in.AddressLat, in.AddressLng); err != nil {
		return nil, err
	}

	type textField struct {
		raw   string
		field string
		max   int
	}
	textFields := []textField{
		{in.GenealogyName, "谱名/名讳", 50},
		{in.CourtesyName, "字/号", 100},
		{in.Aliases, "别名/小名", 200},
		{in.BirthTime, "出生时辰", 20},
		{in.DeathTime, "死亡时辰", 20},
		{in.NativePlace, "籍贯/祖籍", 255},
		{in.BirthPlace, "出生地", 255},
		{in.DeathPlace, "死亡地", 255},
		{in.BurialPlace, "安葬地/墓址", 255},
		{in.RankInFamily, "排行", 50},
		{in.GenerationName, "字辈", 50},
		{in.Branch, "支系/房派", 100},
		{in.Education, "学历", 100},
		{in.Title, "职务/职称", 100},
		{in.Achievements, "主要成就", 2000},
		{in.Bio, "人物简介/生平事迹", 10000},
		{in.Notes, "备注", 5000},
		{in.Phone, "联系电话", 50},
		{in.Wechat, "微信", 100},
		{in.Email, "邮箱", 100},
	}
	values := make([]*string, len(textFields))
	for i := range textFields {
		v, err := textPtr(textFields[i].raw, textFields[i].field, textFields[i].max)
		if err != nil {
			return nil, err
		}
		values[i] = v
	}

	if in.GenerationNumber != nil {
		if *in.GenerationNumber < 1 || *in.GenerationNumber > 999 {
			return nil, apperr.BadRequest("世代/世次应为 1-999 的整数")
		}
	}

	tags, err := normalizeTags(in.Tags)
	if err != nil {
		return nil, err
	}

	birthCalendar := strings.TrimSpace(in.BirthCalendar)
	if birthCalendar == "" {
		birthCalendar = "solar"
	}
	if birthCalendar != "solar" && birthCalendar != "lunar" {
		return nil, apperr.BadRequest("出生历法不合法")
	}
	if birthCalendar == "solar" && in.BirthLeapMonth {
		return nil, apperr.BadRequest("公历生日不能设置闰月")
	}

	var birthDate *string
	var birthParts *dateutil.Parts
	if birthCalendar == "lunar" {
		raw := strings.TrimSpace(in.BirthDate)
		if raw == "" {
			if in.BirthLeapMonth {
				return nil, apperr.BadRequest("未填写出生日期时不能设置闰月")
			}
		} else {
			d, validateErr := lunarutil.ValidateBirthDate(raw, in.BirthLeapMonth, s.now())
			if validateErr != nil {
				return nil, apperr.BadRequest("%s", validateErr.Error())
			}
			birthDate = &raw
			if d.HasDay() {
				solar, convertErr := lunarutil.ToSolar(d)
				if convertErr != nil {
					return nil, apperr.BadRequest("%s", convertErr.Error())
				}
				parts, parseErr := dateutil.Parse(solar)
				if parseErr != nil {
					return nil, apperr.BadRequest("农历日期超出支持范围")
				}
				// 农历日精度换算为公历后参与死亡日期先后比较。
				birthParts = &parts
			}
		}
	} else {
		birthDate, birthParts, err = s.optDate(in.BirthDate, "出生日期")
		if err != nil {
			return nil, err
		}
	}
	if birthDate == nil {
		in.BirthDateApprox = false
		in.BirthTime = ""
		values[3] = nil
	}

	deathCalendar := strings.TrimSpace(in.DeathCalendar)
	if deathCalendar == "" {
		deathCalendar = "solar"
	}
	if deathCalendar != "solar" && deathCalendar != "lunar" {
		return nil, apperr.BadRequest("死亡历法不合法")
	}
	if deathCalendar == "solar" && in.DeathLeapMonth {
		return nil, apperr.BadRequest("公历死亡日期不能设置闰月")
	}

	var deathDate *string
	var deathParts *dateutil.Parts
	if deathCalendar == "lunar" {
		raw := strings.TrimSpace(in.DeathDate)
		if raw == "" {
			if in.DeathLeapMonth {
				return nil, apperr.BadRequest("未填写死亡日期时不能设置闰月")
			}
		} else {
			d, validateErr := lunarutil.ValidateBirthDate(raw, in.DeathLeapMonth, s.now())
			if validateErr != nil {
				if errors.Is(validateErr, lunarutil.ErrFuture) {
					return nil, apperr.BadRequest("死亡日期不能晚于今天")
				}
				return nil, apperr.BadRequest("%s", validateErr.Error())
			}
			deathDate = &raw
			if d.HasDay() {
				solar, convertErr := lunarutil.ToSolar(d)
				if convertErr != nil {
					return nil, apperr.BadRequest("%s", convertErr.Error())
				}
				parts, parseErr := dateutil.Parse(solar)
				if parseErr != nil {
					return nil, apperr.BadRequest("农历日期超出支持范围")
				}
				deathParts = &parts
			}
		}
	} else {
		deathDate, deathParts, err = s.optDate(in.DeathDate, "死亡日期")
		if err != nil {
			return nil, err
		}
	}
	if birthParts != nil && deathParts != nil && dateutil.Compare(*birthParts, *deathParts) > 0 {
		return nil, apperr.BadRequest("死亡日期不能早于出生日期")
	}

	isDeceased := in.IsDeceased
	if deathDate != nil {
		isDeceased = true
	}
	if !isDeceased {
		deathDate = nil
		deathParts = nil
		deathCalendar = "solar"
		in.DeathLeapMonth = false
		in.DeathDateApprox = false
		in.DeathTime = ""
		values[4] = nil
	} else if deathDate == nil {
		in.DeathDateApprox = false
		in.DeathTime = ""
		values[4] = nil
	}

	return &model.Person{
		Name:             name,
		AvatarURL:        trimPtr(avatarRaw),
		Gender:           gender,
		GenealogyName:    values[0],
		CourtesyName:     values[1],
		Aliases:          values[2],
		BirthDate:        birthDate,
		BirthCalendar:    birthCalendar,
		BirthLeapMonth:   in.BirthLeapMonth,
		BirthDateApprox:  in.BirthDateApprox,
		BirthTime:        values[3],
		DeathDate:        deathDate,
		DeathCalendar:    deathCalendar,
		DeathLeapMonth:   in.DeathLeapMonth,
		DeathDateApprox:  in.DeathDateApprox,
		DeathTime:        values[4],
		IsDeceased:       isDeceased,
		Address:          trimPtr(addressRaw),
		AddressLat:       in.AddressLat,
		AddressLng:       in.AddressLng,
		NativePlace:      values[5],
		BirthPlace:       values[6],
		DeathPlace:       values[7],
		BurialPlace:      values[8],
		RankInFamily:     values[9],
		GenerationName:   values[10],
		Branch:           values[11],
		GenerationNumber: in.GenerationNumber,
		Occupation:       trimPtr(occupationRaw),
		Education:        values[12],
		Title:            values[13],
		Achievements:     values[14],
		Bio:              values[15],
		Notes:            values[16],
		Phone:            values[17],
		Wechat:           values[18],
		Email:            values[19],
		Tags:             tags,
		X:                in.X,
		Y:                in.Y,
	}, nil
}

func (s *Service) CreatePerson(ctx context.Context, canvasID string, in model.PersonInput) (*model.Person, error) {
	if err := s.requireCanvas(ctx, canvasID); err != nil {
		return nil, err
	}
	p, err := s.normalizePersonInput(in)
	if err != nil {
		return nil, err
	}
	p.ID = uuid.NewString()
	p.CanvasID = canvasID
	now := s.now().UTC().Format(time.RFC3339)
	p.CreatedAt = now
	p.UpdatedAt = now
	if err := s.store.CreatePerson(ctx, p); err != nil {
		return nil, err
	}
	return p, nil
}

func (s *Service) GetPerson(ctx context.Context, canvasID, id string) (*model.Person, error) {
	p, err := s.store.GetPerson(ctx, canvasID, id)
	if errors.Is(err, store.ErrNotFound) {
		return nil, apperr.NotFound("人物不存在")
	}
	if err != nil {
		return nil, err
	}
	return p, nil
}

func (s *Service) ListPersons(ctx context.Context, canvasID string) ([]model.Person, error) {
	if err := s.requireCanvas(ctx, canvasID); err != nil {
		return nil, err
	}
	return s.store.ListPersons(ctx, canvasID)
}

func (s *Service) UpdatePerson(ctx context.Context, canvasID, id string, in model.PersonInput) (*model.Person, error) {
	existing, err := s.GetPerson(ctx, canvasID, id)
	if err != nil {
		return nil, err
	}
	p, err := s.normalizePersonInput(in)
	if err != nil {
		return nil, err
	}
	p.ID = existing.ID
	p.CanvasID = existing.CanvasID
	p.CreatedAt = existing.CreatedAt
	p.X = existing.X
	p.Y = existing.Y
	p.UpdatedAt = s.now().UTC().Format(time.RFC3339)
	if err := s.store.UpdatePerson(ctx, p); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("人物不存在")
		}
		return nil, err
	}
	return p, nil
}

func (s *Service) UpdatePersonPosition(ctx context.Context, canvasID, id string, in model.PositionInput) (*model.Person, error) {
	if in.X == nil || in.Y == nil {
		return nil, apperr.BadRequest("坐标参数不完整，请同时提供 x 和 y")
	}
	x, y := *in.X, *in.Y
	if math.IsNaN(x) || math.IsNaN(y) || math.IsInf(x, 0) || math.IsInf(y, 0) {
		return nil, apperr.BadRequest("坐标值不合法")
	}
	p, err := s.store.UpdatePersonPosition(ctx, canvasID, id, x, y, s.now().UTC().Format(time.RFC3339))
	if errors.Is(err, store.ErrNotFound) {
		return nil, apperr.NotFound("人物不存在")
	}
	if err != nil {
		return nil, err
	}
	return p, nil
}

func (s *Service) DeletePerson(ctx context.Context, canvasID, id string) error {
	err := s.store.DeletePerson(ctx, canvasID, id)
	if errors.Is(err, store.ErrNotFound) {
		return apperr.NotFound("人物不存在")
	}
	return err
}

func (s *Service) GetGraph(ctx context.Context, canvasID string) (*model.Graph, error) {
	if err := s.requireCanvas(ctx, canvasID); err != nil {
		return nil, err
	}
	persons, err := s.store.ListPersons(ctx, canvasID)
	if err != nil {
		return nil, err
	}
	rels, err := s.store.ListRelationships(ctx, canvasID)
	if err != nil {
		return nil, err
	}
	events, err := s.store.ListEvents(ctx, canvasID)
	if err != nil {
		return nil, err
	}
	sources, err := s.store.ListSources(ctx, canvasID)
	if err != nil {
		return nil, err
	}
	media, err := s.store.ListMedia(ctx, canvasID)
	if err != nil {
		return nil, err
	}
	return &model.Graph{Persons: persons, Relationships: rels, Events: events, Sources: sources, Media: media}, nil
}
