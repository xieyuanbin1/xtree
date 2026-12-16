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

func normalizeCanvasName(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if n := utf8.RuneCountInString(name); n < 1 || n > 50 {
		return "", apperr.BadRequest("请输入画布名称（1-50个字符）")
	}
	return name, nil
}

func (s *Service) requireCanvas(ctx context.Context, canvasID string) error {
	if _, err := s.store.GetCanvas(ctx, canvasID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return apperr.NotFound("画布不存在")
		}
		return err
	}
	return nil
}

func (s *Service) ListCanvases(ctx context.Context) ([]model.Canvas, error) {
	return s.store.ListCanvases(ctx)
}

func (s *Service) CreateCanvas(ctx context.Context, name string) (*model.Canvas, error) {
	s.canvasMu.Lock()
	defer s.canvasMu.Unlock()

	normalized, err := normalizeCanvasName(name)
	if err != nil {
		return nil, err
	}
	now := s.now().UTC().Format(time.RFC3339)
	c := &model.Canvas{
		ID:        uuid.NewString(),
		Name:      normalized,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := s.store.CreateCanvas(ctx, c); err != nil {
		return nil, err
	}
	return c, nil
}

func (s *Service) RenameCanvas(ctx context.Context, id, name string) (*model.Canvas, error) {
	s.canvasMu.Lock()
	defer s.canvasMu.Unlock()

	if err := s.requireCanvas(ctx, id); err != nil {
		return nil, err
	}
	normalized, err := normalizeCanvasName(name)
	if err != nil {
		return nil, err
	}
	now := s.now().UTC().Format(time.RFC3339)
	c, err := s.store.UpdateCanvasName(ctx, id, normalized, now)
	if errors.Is(err, store.ErrNotFound) {
		return nil, apperr.NotFound("画布不存在")
	}
	if err != nil {
		return nil, err
	}
	return c, nil
}

func (s *Service) DeleteCanvas(ctx context.Context, id string) error {
	s.canvasMu.Lock()
	defer s.canvasMu.Unlock()

	if err := s.requireCanvas(ctx, id); err != nil {
		return err
	}
	canvases, err := s.store.ListCanvases(ctx)
	if err != nil {
		return err
	}
	if len(canvases) <= 1 {
		return apperr.BadRequest("至少保留一个画布")
	}
	if err := s.store.DeleteCanvas(ctx, id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return apperr.NotFound("画布不存在")
		}
		return err
	}
	return nil
}
