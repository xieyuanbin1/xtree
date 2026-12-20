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
	var err error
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

	deathDate, deathParts, err := s.optDate(in.DeathDate, "死亡日期")
	if err != nil {
		return nil, err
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
	}

	return &model.Person{
		Name:           name,
		AvatarURL:      trimPtr(avatarRaw),
		Gender:         gender,
		BirthDate:      birthDate,
		BirthCalendar:  birthCalendar,
		BirthLeapMonth: in.BirthLeapMonth,
		DeathDate:      deathDate,
		IsDeceased:     isDeceased,
		Address:        trimPtr(addressRaw),
		Occupation:     trimPtr(occupationRaw),
		X:              in.X,
		Y:              in.Y,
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
	return &model.Graph{Persons: persons, Relationships: rels}, nil
}
