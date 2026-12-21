package service

import (
	"strings"
	"sync"
	"time"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/dateutil"
	"xtree/backend/internal/store"
)

type Service struct {
	store    *store.Store
	now      func() time.Time
	relMu    sync.Mutex
	canvasMu sync.Mutex
	importMu sync.Mutex
}

func New(s *store.Store) *Service {
	return &Service{store: s, now: time.Now}
}

func trimPtr(s string) *string {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return &s
}

func (s *Service) optDate(raw, field string) (*string, *dateutil.Parts, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil, nil
	}
	p, err := dateutil.Parse(raw)
	if err != nil {
		return nil, nil, apperr.BadRequest("%s格式不正确，支持 YYYY、YYYY-MM、YYYY-MM-DD", field)
	}
	if err := dateutil.ValidateNotFuture(raw, s.now()); err != nil {
		return nil, nil, apperr.BadRequest("%s不能晚于今天", field)
	}
	return &raw, &p, nil
}
