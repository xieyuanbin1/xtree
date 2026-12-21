package service

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/dateutil"
	"xtree/backend/internal/model"
	"xtree/backend/internal/store"
)

func createsCycle(rels []model.Relationship, parentID, childID string) bool {
	adj := map[string][]string{}
	for _, r := range rels {
		if r.Type == "parent_child" {
			adj[r.FromPersonID] = append(adj[r.FromPersonID], r.ToPersonID)
		}
	}
	seen := map[string]bool{}
	var dfs func(cur string) bool
	dfs = func(cur string) bool {
		if cur == parentID {
			return true
		}
		if seen[cur] {
			return false
		}
		seen[cur] = true
		for _, nxt := range adj[cur] {
			if dfs(nxt) {
				return true
			}
		}
		return false
	}
	return dfs(childID)
}

var parentRoleLabel = map[string]string{
	"biological:father": "生父",
	"biological:mother": "生母",
	"adoptive:father":   "养父",
	"adoptive:mother":   "养母",
	"step:father":       "继父",
	"step:mother":       "继母",
	"foster:father":     "寄养父",
	"foster:mother":     "寄养母",
	"heir:father":       "嗣父",
	"heir:mother":       "嗣母",
}

func roleExistErr(parentType, parentRole string) error {
	label := parentRoleLabel[parentType+":"+parentRole]
	if label == "" {
		label = "该角色"
	}
	return apperr.BadRequest("该子女已存在%s", label)
}

func normalizeParentType(raw string) (string, error) {
	parentType := strings.TrimSpace(raw)
	if parentType == "" {
		parentType = "biological"
	}
	switch parentType {
	case "biological", "adoptive", "step", "foster", "heir":
		return parentType, nil
	default:
		return "", apperr.BadRequest("父母类型不合法")
	}
}

func normalizeOrder(raw *int, field string) (*int, error) {
	if raw == nil {
		return nil, nil
	}
	if *raw < 1 || *raw > 999 {
		return nil, apperr.BadRequest("%s应为 1-999 的整数", field)
	}
	v := *raw
	return &v, nil
}

func normalizeParentRole(raw string) (string, error) {
	parentRole := strings.TrimSpace(raw)
	switch parentRole {
	case "father", "mother":
		return parentRole, nil
	default:
		return "", apperr.BadRequest("请选择父亲/母亲角色")
	}
}

func (s *Service) validateSpouseDates(isDivorced bool, marriageRaw, divorceRaw string) (*string, *string, bool, error) {
	marriageDate, marriageParts, err := s.optDate(marriageRaw, "结婚日期")
	if err != nil {
		return nil, nil, false, err
	}
	divorceDate, divorceParts, err := s.optDate(divorceRaw, "离婚日期")
	if err != nil {
		return nil, nil, false, err
	}
	divorced := isDivorced
	if divorceDate != nil {
		divorced = true
	}
	if !divorced {
		divorceDate = nil
		divorceParts = nil
	}
	if marriageParts != nil && divorceParts != nil && dateutil.Compare(*divorceParts, *marriageParts) < 0 {
		return nil, nil, false, apperr.BadRequest("离婚日期不能早于结婚日期")
	}
	return marriageDate, divorceDate, divorced, nil
}

func (s *Service) CreateRelationship(ctx context.Context, canvasID string, in model.RelationshipInput) (*model.Relationship, error) {
	s.relMu.Lock()
	defer s.relMu.Unlock()
	if err := s.requireCanvas(ctx, canvasID); err != nil {
		return nil, err
	}
	relType := strings.TrimSpace(in.Type)
	from := strings.TrimSpace(in.FromPersonID)
	to := strings.TrimSpace(in.ToPersonID)
	if from == "" || to == "" {
		return nil, apperr.BadRequest("请选择关联人物")
	}
	if from == to {
		return nil, apperr.BadRequest("不能与本人建立关系")
	}

	for _, id := range []string{from, to} {
		if _, err := s.store.GetPerson(ctx, canvasID, id); err != nil {
			if errors.Is(err, store.ErrNotFound) {
				return nil, apperr.BadRequest("关联人物不存在")
			}
			return nil, err
		}
	}

	existing, err := s.store.FindRelationshipBetweenPair(ctx, canvasID, from, to)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return nil, apperr.BadRequest("关系已存在")
	}

	rel := &model.Relationship{
		CanvasID:     canvasID,
		Type:         relType,
		FromPersonID: from,
		ToPersonID:   to,
	}

	switch relType {
	case "spouse":
		if strings.TrimSpace(in.ParentType) != "" || strings.TrimSpace(in.ParentRole) != "" {
			return nil, apperr.BadRequest("配偶关系不能设置父母类型或角色")
		}
		if in.ChildOrder != nil {
			return nil, apperr.BadRequest("配偶关系不能设置子女排行")
		}
		spouseOrder, err := normalizeOrder(in.SpouseOrder, "配偶顺序")
		if err != nil {
			return nil, err
		}
		if from > to {
			rel.FromPersonID, rel.ToPersonID = to, from
		}
		marriageDate, divorceDate, isDivorced, err := s.validateSpouseDates(in.IsDivorced, in.MarriageDate, in.DivorceDate)
		if err != nil {
			return nil, err
		}
		rel.MarriageDate = marriageDate
		rel.DivorceDate = divorceDate
		rel.IsDivorced = isDivorced
		rel.SpouseOrder = spouseOrder

	case "parent_child":
		parentType, err := normalizeParentType(in.ParentType)
		if err != nil {
			return nil, err
		}
		parentRole, err := normalizeParentRole(in.ParentRole)
		if err != nil {
			return nil, err
		}
		if in.SpouseOrder != nil {
			return nil, apperr.BadRequest("父母子女关系不能设置配偶顺序")
		}
		childOrder, err := normalizeOrder(in.ChildOrder, "子女排行")
		if err != nil {
			return nil, err
		}
		if strings.TrimSpace(in.MarriageDate) != "" || strings.TrimSpace(in.DivorceDate) != "" || in.IsDivorced {
			return nil, apperr.BadRequest("父母子女关系不能设置婚姻信息")
		}

		rels, err := s.store.ListRelationships(ctx, canvasID)
		if err != nil {
			return nil, err
		}
		for _, r := range rels {
			if r.Type != "parent_child" || r.ToPersonID != to || r.FromPersonID == from {
				continue
			}
			if r.ParentType != nil && *r.ParentType == parentType && r.ParentRole != nil && *r.ParentRole == parentRole {
				return nil, roleExistErr(parentType, parentRole)
			}
		}
		if createsCycle(rels, from, to) {
			return nil, apperr.BadRequest("不能建立循环的亲子关系")
		}
		rel.ParentType = &parentType
		rel.ParentRole = &parentRole
		rel.ChildOrder = childOrder

	default:
		return nil, apperr.BadRequest("关系类型不合法")
	}

	rel.ID = uuid.NewString()
	now := s.now().UTC().Format(time.RFC3339)
	rel.CreatedAt = now
	rel.UpdatedAt = now
	if err := s.store.CreateRelationship(ctx, rel); err != nil {
		return nil, err
	}
	return rel, nil
}

func (s *Service) UpdateRelationship(ctx context.Context, canvasID, id string, in model.RelationshipUpdateInput) (*model.Relationship, error) {
	s.relMu.Lock()
	defer s.relMu.Unlock()
	rel, err := s.store.GetRelationship(ctx, canvasID, id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("关系不存在")
		}
		return nil, err
	}

	switch rel.Type {
	case "spouse":
		if in.ChildOrder != nil {
			return nil, apperr.BadRequest("配偶关系不能设置子女排行")
		}
		spouseOrder, err := normalizeOrder(in.SpouseOrder, "配偶顺序")
		if err != nil {
			return nil, err
		}
		marriageDate, divorceDate, isDivorced, err := s.validateSpouseDates(in.IsDivorced, in.MarriageDate, in.DivorceDate)
		if err != nil {
			return nil, err
		}
		rel.MarriageDate = marriageDate
		rel.DivorceDate = divorceDate
		rel.IsDivorced = isDivorced
		rel.ParentType = nil
		rel.ParentRole = nil
		rel.ChildOrder = nil
		rel.SpouseOrder = spouseOrder

	case "parent_child":
		parentType, err := normalizeParentType(in.ParentType)
		if err != nil {
			return nil, err
		}
		parentRole, err := normalizeParentRole(in.ParentRole)
		if err != nil {
			return nil, err
		}
		if in.SpouseOrder != nil {
			return nil, apperr.BadRequest("父母子女关系不能设置配偶顺序")
		}
		childOrder, err := normalizeOrder(in.ChildOrder, "子女排行")
		if err != nil {
			return nil, err
		}
		rels, err := s.store.ListRelationships(ctx, canvasID)
		if err != nil {
			return nil, err
		}
		for _, r := range rels {
			if r.ID == id || r.Type != "parent_child" || r.ToPersonID != rel.ToPersonID {
				continue
			}
			if r.ParentType != nil && *r.ParentType == parentType && r.ParentRole != nil && *r.ParentRole == parentRole {
				return nil, roleExistErr(parentType, parentRole)
			}
		}
		rel.ParentType = &parentType
		rel.ParentRole = &parentRole
		rel.ChildOrder = childOrder
		rel.SpouseOrder = nil
		rel.IsDivorced = false
		rel.MarriageDate = nil
		rel.DivorceDate = nil

	default:
		return nil, apperr.BadRequest("关系类型不合法")
	}

	rel.UpdatedAt = s.now().UTC().Format(time.RFC3339)
	if err := s.store.UpdateRelationship(ctx, rel); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("关系不存在")
		}
		return nil, err
	}
	return rel, nil
}

func (s *Service) DeleteRelationship(ctx context.Context, canvasID, id string) error {
	s.relMu.Lock()
	defer s.relMu.Unlock()
	err := s.store.DeleteRelationship(ctx, canvasID, id)
	if errors.Is(err, store.ErrNotFound) {
		return apperr.NotFound("关系不存在")
	}
	return err
}

func (s *Service) ListRelationships(ctx context.Context, canvasID string) ([]model.Relationship, error) {
	if err := s.requireCanvas(ctx, canvasID); err != nil {
		return nil, err
	}
	return s.store.ListRelationships(ctx, canvasID)
}
