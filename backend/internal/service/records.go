package service

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
	"xtree/backend/internal/store"
)

func (s *Service) requirePerson(ctx context.Context, canvasID, personID string) (string, error) {
	if err := s.requireCanvas(ctx, canvasID); err != nil {
		return "", err
	}
	if _, err := s.store.GetPerson(ctx, canvasID, personID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return "", apperr.NotFound("人物不存在")
		}
		return "", err
	}
	return personID, nil
}

func requiredTitle(raw, field string, max int) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || utf8.RuneCountInString(trimmed) > max {
		return "", apperr.BadRequest("请输入%s（1-%d个字符）", field, max)
	}
	return trimmed, nil
}

func normalizeEventInput(in model.PersonEventInput) (*model.PersonEvent, error) {
	eventType := strings.TrimSpace(in.Type)
	if eventType == "" {
		eventType = "other"
	}
	switch eventType {
	case "migration", "marriage", "education", "career", "honor", "other":
	default:
		return nil, apperr.BadRequest("事件类型不合法")
	}
	title, err := requiredTitle(in.Title, "事件标题", 100)
	if err != nil {
		return nil, err
	}
	location, err := textPtr(in.Location, "事件地点", 255)
	if err != nil {
		return nil, err
	}
	description, err := textPtr(in.Description, "事件描述", 2000)
	if err != nil {
		return nil, err
	}
	return &model.PersonEvent{
		Type:        eventType,
		Title:       title,
		Location:    location,
		Description: description,
	}, nil
}

func (s *Service) CreateEvent(ctx context.Context, canvasID, personID string, in model.PersonEventInput) (*model.PersonEvent, error) {
	if _, err := s.requirePerson(ctx, canvasID, personID); err != nil {
		return nil, err
	}
	e, err := normalizeEventInput(in)
	if err != nil {
		return nil, err
	}
	eventDate, _, err := s.optDate(in.EventDate, "事件日期")
	if err != nil {
		return nil, err
	}
	e.ID = uuid.NewString()
	e.CanvasID = canvasID
	e.PersonID = personID
	e.EventDate = eventDate
	now := s.now().UTC().Format(time.RFC3339)
	e.CreatedAt, e.UpdatedAt = now, now
	if err := s.store.CreateEvent(ctx, e); err != nil {
		return nil, err
	}
	return e, nil
}

func (s *Service) UpdateEvent(ctx context.Context, canvasID, id string, in model.PersonEventInput) (*model.PersonEvent, error) {
	existing, err := s.store.GetEvent(ctx, canvasID, id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("事件不存在")
		}
		return nil, err
	}
	e, err := normalizeEventInput(in)
	if err != nil {
		return nil, err
	}
	eventDate, _, err := s.optDate(in.EventDate, "事件日期")
	if err != nil {
		return nil, err
	}
	e.ID = existing.ID
	e.CanvasID = existing.CanvasID
	e.PersonID = existing.PersonID
	e.CreatedAt = existing.CreatedAt
	e.EventDate = eventDate
	e.UpdatedAt = s.now().UTC().Format(time.RFC3339)
	if err := s.store.UpdateEvent(ctx, e); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("事件不存在")
		}
		return nil, err
	}
	return e, nil
}

func (s *Service) DeleteEvent(ctx context.Context, canvasID, id string) error {
	err := s.store.DeleteEvent(ctx, canvasID, id)
	if errors.Is(err, store.ErrNotFound) {
		return apperr.NotFound("事件不存在")
	}
	return err
}

func normalizeSourceInput(in model.PersonSourceInput) (*model.PersonSource, error) {
	sourceType := strings.TrimSpace(in.SourceType)
	if sourceType == "" {
		sourceType = "other"
	}
	switch sourceType {
	case "genealogy", "oral", "inscription", "certificate", "archive", "other":
	default:
		return nil, apperr.BadRequest("资料来源类型不合法")
	}
	title, err := requiredTitle(in.Title, "来源名称", 100)
	if err != nil {
		return nil, err
	}
	provider, err := textPtr(in.Provider, "提供人", 100)
	if err != nil {
		return nil, err
	}
	reliability := strings.TrimSpace(in.Reliability)
	if reliability == "" {
		reliability = "medium"
	}
	switch reliability {
	case "high", "medium", "low":
	default:
		return nil, apperr.BadRequest("可信度不合法")
	}
	description, err := textPtr(in.Description, "来源说明", 2000)
	if err != nil {
		return nil, err
	}
	return &model.PersonSource{
		SourceType:  sourceType,
		Title:       title,
		Provider:    provider,
		Reliability: reliability,
		Description: description,
	}, nil
}

func (s *Service) CreateSource(ctx context.Context, canvasID, personID string, in model.PersonSourceInput) (*model.PersonSource, error) {
	if _, err := s.requirePerson(ctx, canvasID, personID); err != nil {
		return nil, err
	}
	src, err := normalizeSourceInput(in)
	if err != nil {
		return nil, err
	}
	src.ID = uuid.NewString()
	src.CanvasID = canvasID
	src.PersonID = personID
	now := s.now().UTC().Format(time.RFC3339)
	src.CreatedAt, src.UpdatedAt = now, now
	if err := s.store.CreateSource(ctx, src); err != nil {
		return nil, err
	}
	return src, nil
}

func (s *Service) UpdateSource(ctx context.Context, canvasID, id string, in model.PersonSourceInput) (*model.PersonSource, error) {
	existing, err := s.store.GetSource(ctx, canvasID, id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("资料来源不存在")
		}
		return nil, err
	}
	src, err := normalizeSourceInput(in)
	if err != nil {
		return nil, err
	}
	src.ID = existing.ID
	src.CanvasID = existing.CanvasID
	src.PersonID = existing.PersonID
	src.CreatedAt = existing.CreatedAt
	src.UpdatedAt = s.now().UTC().Format(time.RFC3339)
	if err := s.store.UpdateSource(ctx, src); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("资料来源不存在")
		}
		return nil, err
	}
	return src, nil
}

func (s *Service) DeleteSource(ctx context.Context, canvasID, id string) error {
	err := s.store.DeleteSource(ctx, canvasID, id)
	if errors.Is(err, store.ErrNotFound) {
		return apperr.NotFound("资料来源不存在")
	}
	return err
}

func normalizeMediaInput(in model.PersonMediaInput) (*model.PersonMedia, error) {
	mediaType := strings.TrimSpace(in.MediaType)
	switch mediaType {
	case "image", "document":
	default:
		return nil, apperr.BadRequest("附件类型不合法")
	}
	url := strings.TrimSpace(in.URL)
	if !strings.HasPrefix(url, "/uploads/") || strings.Contains(url, "..") || utf8.RuneCountInString(url) > 500 {
		return nil, apperr.BadRequest("附件地址不合法")
	}
	title, err := textPtr(in.Title, "附件标题", 100)
	if err != nil {
		return nil, err
	}
	fileName, err := textPtr(in.FileName, "文件名", 255)
	if err != nil {
		return nil, err
	}
	mimeType, err := textPtr(in.MimeType, "文件类型", 100)
	if err != nil {
		return nil, err
	}
	if in.SizeBytes < 0 {
		return nil, apperr.BadRequest("文件大小不合法")
	}
	return &model.PersonMedia{
		MediaType: mediaType,
		Title:     title,
		URL:       url,
		FileName:  fileName,
		MimeType:  mimeType,
		SizeBytes: in.SizeBytes,
	}, nil
}

func (s *Service) CreateMedia(ctx context.Context, canvasID, personID string, in model.PersonMediaInput) (*model.PersonMedia, error) {
	if _, err := s.requirePerson(ctx, canvasID, personID); err != nil {
		return nil, err
	}
	m, err := normalizeMediaInput(in)
	if err != nil {
		return nil, err
	}
	m.ID = uuid.NewString()
	m.CanvasID = canvasID
	m.PersonID = personID
	now := s.now().UTC().Format(time.RFC3339)
	m.CreatedAt, m.UpdatedAt = now, now
	if err := s.store.CreateMedia(ctx, m); err != nil {
		return nil, err
	}
	return m, nil
}

func (s *Service) UpdateMediaTitle(ctx context.Context, canvasID, id, title string) (*model.PersonMedia, error) {
	existing, err := s.store.GetMedia(ctx, canvasID, id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("附件不存在")
		}
		return nil, err
	}
	trimmed, err := textPtr(title, "附件标题", 100)
	if err != nil {
		return nil, err
	}
	existing.Title = trimmed
	existing.UpdatedAt = s.now().UTC().Format(time.RFC3339)
	if err := s.store.UpdateMedia(ctx, existing); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("附件不存在")
		}
		return nil, err
	}
	return existing, nil
}

func (s *Service) DeleteMedia(ctx context.Context, canvasID, id string) (*model.PersonMedia, error) {
	existing, err := s.store.GetMedia(ctx, canvasID, id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("附件不存在")
		}
		return nil, err
	}
	if err := s.store.DeleteMedia(ctx, canvasID, id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("附件不存在")
		}
		return nil, err
	}
	return existing, nil
}

// IsUploadReferenced 判断上传文件 URL 是否仍被任意人物头像或多媒体附件引用。
func (s *Service) IsUploadReferenced(ctx context.Context, url string) (bool, error) {
	return s.store.IsUploadURLReferenced(ctx, url)
}
