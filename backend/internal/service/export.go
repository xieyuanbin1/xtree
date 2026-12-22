package service

import (
	"context"
	"errors"
	"fmt"
	"log"
	"strings"
	"time"
	"unicode/utf8"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
	"xtree/backend/internal/store"
)

func strValue(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func (s *Service) exportCanvasData(ctx context.Context, canvasID string) (*model.CanvasExport, error) {
	cv, err := s.store.GetCanvas(ctx, canvasID)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, apperr.NotFound("画布不存在")
		}
		return nil, err
	}
	graph, err := s.GetGraph(ctx, canvasID)
	if err != nil {
		return nil, err
	}
	persons := graph.Persons
	if persons == nil {
		persons = []model.Person{}
	}
	rels := graph.Relationships
	if rels == nil {
		rels = []model.Relationship{}
	}
	events := graph.Events
	if events == nil {
		events = []model.PersonEvent{}
	}
	sources := graph.Sources
	if sources == nil {
		sources = []model.PersonSource{}
	}
	media := graph.Media
	if media == nil {
		media = []model.PersonMedia{}
	}
	return &model.CanvasExport{
		Name:          cv.Name,
		Persons:       persons,
		Relationships: rels,
		Events:        events,
		Sources:       sources,
		Media:         media,
	}, nil
}

func (s *Service) ExportCanvas(ctx context.Context, canvasID string) (*model.ExportDocument, error) {
	ce, err := s.exportCanvasData(ctx, canvasID)
	if err != nil {
		return nil, err
	}
	return &model.ExportDocument{
		Format:     model.ExportFormat,
		Version:    model.ExportVersion,
		ExportedAt: s.now().UTC().Format(time.RFC3339),
		Canvases:   []model.CanvasExport{*ce},
	}, nil
}

func (s *Service) ExportAll(ctx context.Context) (*model.ExportDocument, error) {
	canvases, err := s.store.ListCanvases(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]model.CanvasExport, 0, len(canvases))
	for _, cv := range canvases {
		ce, err := s.exportCanvasData(ctx, cv.ID)
		if err != nil {
			return nil, err
		}
		out = append(out, *ce)
	}
	return &model.ExportDocument{
		Format:     model.ExportFormat,
		Version:    model.ExportVersion,
		ExportedAt: s.now().UTC().Format(time.RFC3339),
		Canvases:   out,
	}, nil
}

func remapUploadURL(raw string, remap map[string]string) string {
	if len(remap) == 0 {
		return raw
	}
	if mapped, ok := remap[raw]; ok {
		return mapped
	}
	return raw
}

func personInputFromExport(p model.Person, remap map[string]string) model.PersonInput {
	return model.PersonInput{
		Name:             p.Name,
		AvatarURL:        remapUploadURL(strValue(p.AvatarURL), remap),
		Gender:           p.Gender,
		GenealogyName:    strValue(p.GenealogyName),
		CourtesyName:     strValue(p.CourtesyName),
		Aliases:          strValue(p.Aliases),
		BirthDate:        strValue(p.BirthDate),
		BirthCalendar:    p.BirthCalendar,
		BirthLeapMonth:   p.BirthLeapMonth,
		BirthDateApprox:  p.BirthDateApprox,
		BirthTime:        strValue(p.BirthTime),
		DeathDate:        strValue(p.DeathDate),
		DeathCalendar:    p.DeathCalendar,
		DeathLeapMonth:   p.DeathLeapMonth,
		DeathDateApprox:  p.DeathDateApprox,
		DeathTime:        strValue(p.DeathTime),
		IsDeceased:       p.IsDeceased,
		Address:          strValue(p.Address),
		AddressLat:       p.AddressLat,
		AddressLng:       p.AddressLng,
		NativePlace:      strValue(p.NativePlace),
		BirthPlace:       strValue(p.BirthPlace),
		DeathPlace:       strValue(p.DeathPlace),
		BurialPlace:      strValue(p.BurialPlace),
		RankInFamily:     strValue(p.RankInFamily),
		GenerationName:   strValue(p.GenerationName),
		Branch:           strValue(p.Branch),
		GenerationNumber: p.GenerationNumber,
		Occupation:       strValue(p.Occupation),
		Education:        strValue(p.Education),
		Title:            strValue(p.Title),
		Achievements:     strValue(p.Achievements),
		Bio:              strValue(p.Bio),
		Notes:            strValue(p.Notes),
		Phone:            strValue(p.Phone),
		Wechat:           strValue(p.Wechat),
		Email:            strValue(p.Email),
		Tags:             p.Tags,
		X:                p.X,
		Y:                p.Y,
	}
}

func importWrapError(canvasName, subject string, err error) error {
	var ae *apperr.Error
	if errors.As(err, &ae) && ae.Status == 400 {
		return apperr.BadRequest("画布「%s」%s导入失败：%s", canvasName, subject, ae.Message)
	}
	return err
}

func uniqueCanvasName(base string, used map[string]bool) string {
	if !used[base] {
		used[base] = true
		return base
	}
	baseRunes := []rune(base)
	for i := 1; ; i++ {
		suffix := "（导入）"
		if i > 1 {
			suffix = fmt.Sprintf("（导入 %d）", i)
		}
		maxBase := 50 - utf8.RuneCountInString(suffix)
		if maxBase < 1 {
			maxBase = 1
		}
		if len(baseRunes) > maxBase {
			baseRunes = baseRunes[:maxBase]
		}
		candidate := string(baseRunes) + suffix
		if !used[candidate] {
			used[candidate] = true
			return candidate
		}
	}
}

func (s *Service) importCanvas(ctx context.Context, ce model.CanvasExport, usedNames map[string]bool, result *model.ImportResult, created *[]model.Canvas, remap map[string]string) error {
	name, err := normalizeCanvasName(ce.Name)
	if err != nil {
		return err
	}
	name = uniqueCanvasName(name, usedNames)
	cv, err := s.CreateCanvas(ctx, name)
	if err != nil {
		return err
	}
	*created = append(*created, *cv)
	result.Canvases = append(result.Canvases, *cv)

	idMap := make(map[string]string, len(ce.Persons))
	for i, p := range ce.Persons {
		oldID := strings.TrimSpace(p.ID)
		if oldID == "" {
			return fmt.Errorf("画布「%s」第 %d 个人物缺少 ID", name, i+1)
		}
		if _, exists := idMap[oldID]; exists {
			return fmt.Errorf("画布「%s」人物 ID 重复：%s", name, oldID)
		}
		created, err := s.CreatePerson(ctx, cv.ID, personInputFromExport(p, remap))
		if err != nil {
			subject := fmt.Sprintf("第 %d 个人物", i+1)
			if strings.TrimSpace(p.Name) != "" {
				subject = fmt.Sprintf("人物「%s」", strings.TrimSpace(p.Name))
			}
			return importWrapError(name, subject, err)
		}
		idMap[oldID] = created.ID
		result.PersonCount++
	}

	for i, r := range ce.Relationships {
		from, ok := idMap[strings.TrimSpace(r.FromPersonID)]
		if !ok {
			return apperr.BadRequest("画布「%s」第 %d 条关系关联的人物不存在", name, i+1)
		}
		to, ok := idMap[strings.TrimSpace(r.ToPersonID)]
		if !ok {
			return apperr.BadRequest("画布「%s」第 %d 条关系关联的人物不存在", name, i+1)
		}
		in := model.RelationshipInput{
			Type:         r.Type,
			FromPersonID: from,
			ToPersonID:   to,
			IsDivorced:   r.IsDivorced,
			MarriageDate: strValue(r.MarriageDate),
			DivorceDate:  strValue(r.DivorceDate),
			ParentType:   strValue(r.ParentType),
			ParentRole:   strValue(r.ParentRole),
			ChildOrder:   r.ChildOrder,
			SpouseOrder:  r.SpouseOrder,
		}
		if _, err := s.CreateRelationship(ctx, cv.ID, in); err != nil {
			return importWrapError(name, fmt.Sprintf("第 %d 条关系", i+1), err)
		}
		result.RelationshipCount++
	}

	for i, e := range ce.Events {
		personID, ok := idMap[strings.TrimSpace(e.PersonID)]
		if !ok {
			return apperr.BadRequest("画布「%s」第 %d 条事件关联的人物不存在", name, i+1)
		}
		_, err := s.CreateEvent(ctx, cv.ID, personID, model.PersonEventInput{
			Type:        e.Type,
			Title:       e.Title,
			EventDate:   strValue(e.EventDate),
			Location:    strValue(e.Location),
			Description: strValue(e.Description),
		})
		if err != nil {
			return importWrapError(name, fmt.Sprintf("第 %d 条事件", i+1), err)
		}
		result.EventCount++
	}

	for i, src := range ce.Sources {
		personID, ok := idMap[strings.TrimSpace(src.PersonID)]
		if !ok {
			return apperr.BadRequest("画布「%s」第 %d 条资料来源关联的人物不存在", name, i+1)
		}
		_, err := s.CreateSource(ctx, cv.ID, personID, model.PersonSourceInput{
			SourceType:  src.SourceType,
			Title:       src.Title,
			Provider:    strValue(src.Provider),
			Reliability: src.Reliability,
			Description: strValue(src.Description),
		})
		if err != nil {
			return importWrapError(name, fmt.Sprintf("第 %d 条资料来源", i+1), err)
		}
		result.SourceCount++
	}

	for i, m := range ce.Media {
		personID, ok := idMap[strings.TrimSpace(m.PersonID)]
		if !ok {
			return apperr.BadRequest("画布「%s」第 %d 个附件关联的人物不存在", name, i+1)
		}
		_, err := s.CreateMedia(ctx, cv.ID, personID, model.PersonMediaInput{
			MediaType: m.MediaType,
			Title:     strValue(m.Title),
			URL:       remapUploadURL(m.URL, remap),
			FileName:  strValue(m.FileName),
			MimeType:  strValue(m.MimeType),
			SizeBytes: m.SizeBytes,
		})
		if err != nil {
			return importWrapError(name, fmt.Sprintf("第 %d 个附件", i+1), err)
		}
		result.MediaCount++
	}

	return nil
}

// ValidateExportDocument 校验导出文档头部，供 JSON 与 ZIP 导入在写入资源前复用。
func ValidateExportDocument(doc *model.ExportDocument) error {
	if doc == nil || strings.TrimSpace(doc.Format) != model.ExportFormat {
		return apperr.BadRequest("不是有效的 xtree 导出文件")
	}
	if doc.Version != model.ExportVersion {
		return apperr.BadRequest("不支持的导出文件版本：%d", doc.Version)
	}
	if len(doc.Canvases) == 0 {
		return apperr.BadRequest("导出文件中没有画布数据")
	}
	return nil
}

func (s *Service) ImportCanvases(ctx context.Context, doc *model.ExportDocument) (*model.ImportResult, error) {
	return s.ImportCanvasesWithRemap(ctx, doc, nil)
}

// ImportCanvasesWithRemap 与 ImportCanvases 相同，但会把头像/附件 URL 按 remap 替换为新地址（用于 ZIP 资源导入）。
func (s *Service) ImportCanvasesWithRemap(ctx context.Context, doc *model.ExportDocument, remap map[string]string) (*model.ImportResult, error) {
	s.importMu.Lock()
	defer s.importMu.Unlock()

	if err := ValidateExportDocument(doc); err != nil {
		return nil, err
	}

	canvases, err := s.store.ListCanvases(ctx)
	if err != nil {
		return nil, err
	}
	usedNames := make(map[string]bool, len(canvases))
	for _, cv := range canvases {
		usedNames[cv.Name] = true
	}

	result := &model.ImportResult{Canvases: []model.Canvas{}}
	var created []model.Canvas
	for _, ce := range doc.Canvases {
		if err := s.importCanvas(ctx, ce, usedNames, result, &created, remap); err != nil {
			for _, c := range created {
				if delErr := s.store.DeleteCanvas(ctx, c.ID); delErr != nil {
					log.Printf("rollback imported canvas %s: %v", c.ID, delErr)
				}
			}
			return nil, err
		}
	}
	return result, nil
}
