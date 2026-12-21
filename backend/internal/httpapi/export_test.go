package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"xtree/backend/internal/model"
)

func TestExportImportHTTP(t *testing.T) {
	ts := newTestServer(t)

	status, code, data := ts.doJSON(http.MethodGet, "/api/v1/canvases", nil)
	if status != 200 || code != 0 {
		t.Fatalf("list canvases: %d %d", status, code)
	}
	var canvases []canvasResp
	if err := json.Unmarshal(data, &canvases); err != nil {
		t.Fatal(err)
	}
	cid := canvases[0].ID

	status, code, p1Data := ts.doJSON(http.MethodPost, "/api/v1/canvases/"+cid+"/persons", map[string]any{
		"name": "导出甲", "gender": "male", "x": 10, "y": 20,
		"birthDate": "1990-05-06", "birthCalendar": "solar", "birthDateApprox": true,
		"addressLat": 31.2, "addressLng": 121.4, "tags": []string{"入赘"},
	})
	if status != 200 || code != 0 {
		t.Fatalf("create p1: %d %d", status, code)
	}
	var p1 personResp
	if err := json.Unmarshal(p1Data, &p1); err != nil {
		t.Fatal(err)
	}
	_, _, p2Data := ts.doJSON(http.MethodPost, "/api/v1/canvases/"+cid+"/persons", map[string]any{
		"name": "导出乙", "gender": "female", "x": -30, "y": 40,
	})
	var p2 personResp
	if err := json.Unmarshal(p2Data, &p2); err != nil {
		t.Fatal(err)
	}
	status, code, _ = ts.doJSON(http.MethodPost, "/api/v1/canvases/"+cid+"/relationships", map[string]any{
		"type": "spouse", "fromPersonId": p1.ID, "toPersonId": p2.ID,
		"marriageDate": "2015-01", "spouseOrder": 1,
	})
	if status != 200 || code != 0 {
		t.Fatalf("create relationship: %d %d", status, code)
	}
	status, code, _ = ts.doJSON(http.MethodPost, "/api/v1/canvases/"+cid+"/persons/"+p1.ID+"/events", map[string]any{
		"type": "career", "title": "赴任", "eventDate": "2012-03",
	})
	if status != 200 || code != 0 {
		t.Fatalf("create event: %d %d", status, code)
	}

	// Export one canvas.
	status, code, data = ts.doJSON(http.MethodGet, "/api/v1/canvases/"+cid+"/export", nil)
	if status != 200 || code != 0 {
		t.Fatalf("export canvas: %d %d", status, code)
	}
	var doc model.ExportDocument
	if err := json.Unmarshal(data, &doc); err != nil {
		t.Fatal(err)
	}
	if doc.Format != model.ExportFormat || doc.Version != model.ExportVersion || len(doc.Canvases) != 1 {
		t.Fatalf("unexpected export doc: %+v", doc)
	}
	if len(doc.Canvases[0].Persons) != 2 || len(doc.Canvases[0].Relationships) != 1 || len(doc.Canvases[0].Events) != 1 {
		t.Fatalf("unexpected export contents: %+v", doc.Canvases[0])
	}

	// Import into a new canvas.
	status, code, data = ts.doJSON(http.MethodPost, "/api/v1/import", doc)
	if status != 200 || code != 0 {
		t.Fatalf("import: %d %d", status, code)
	}
	var result model.ImportResult
	if err := json.Unmarshal(data, &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Canvases) != 1 || result.Canvases[0].Name != "我的画布（导入）" ||
		result.PersonCount != 2 || result.RelationshipCount != 1 || result.EventCount != 1 {
		t.Fatalf("unexpected import result: %+v", result)
	}
	importedID := result.Canvases[0].ID
	if importedID == cid {
		t.Fatal("import should create a new canvas")
	}

	status, code, data = ts.doJSON(http.MethodGet, "/api/v1/canvases/"+importedID+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("imported graph: %d %d", status, code)
	}
	var graph model.Graph
	if err := json.Unmarshal(data, &graph); err != nil {
		t.Fatal(err)
	}
	if len(graph.Persons) != 2 || len(graph.Relationships) != 1 || len(graph.Events) != 1 {
		t.Fatalf("unexpected imported graph: %+v", graph)
	}
	var jia, yi *model.Person
	for i := range graph.Persons {
		switch graph.Persons[i].Name {
		case "导出甲":
			jia = &graph.Persons[i]
		case "导出乙":
			yi = &graph.Persons[i]
		}
	}
	if jia == nil || yi == nil {
		t.Fatalf("persons missing after import: %+v", graph.Persons)
	}
	if jia.X != 10 || jia.Y != 20 || yi.X != -30 || yi.Y != 40 {
		t.Fatalf("coordinates not imported: %+v", graph.Persons)
	}
	if jia.AddressLat == nil || *jia.AddressLat != 31.2 || jia.AddressLng == nil || *jia.AddressLng != 121.4 ||
		len(jia.Tags) != 1 || jia.Tags[0] != "入赘" || !jia.BirthDateApprox || jia.BirthDate == nil {
		t.Fatalf("person fields not imported: %+v", jia)
	}

	// Export all canvases now includes both.
	status, code, data = ts.doJSON(http.MethodGet, "/api/v1/export", nil)
	if status != 200 || code != 0 {
		t.Fatalf("export all: %d %d", status, code)
	}
	var all model.ExportDocument
	if err := json.Unmarshal(data, &all); err != nil {
		t.Fatal(err)
	}
	if len(all.Canvases) != 2 {
		t.Fatalf("expected 2 canvases in full export, got %d", len(all.Canvases))
	}

	// Invalid inputs.
	status, env := ts.doRaw(http.MethodPost, "/api/v1/import", "{not-json")
	if status != http.StatusBadRequest || env.Code != 40001 || !strings.Contains(env.Message, "导入文件格式错误") {
		t.Fatalf("malformed import = %d %+v", status, env)
	}
	status, env = ts.doRaw(http.MethodPost, "/api/v1/import", `{"format":"wrong","version":1,"canvases":[]}`)
	if status != http.StatusBadRequest || !strings.Contains(env.Message, "不是有效的 xtree 导出文件") {
		t.Fatalf("wrong format import = %d %+v", status, env)
	}
	status, env = ts.doEnvelope(http.MethodGet, "/api/v1/canvases/missing/export", nil)
	if status != http.StatusNotFound || env.Message != "画布不存在" {
		t.Fatalf("missing canvas export = %d %+v", status, env)
	}

	// Failed multi-canvas import rolls back all created canvases.
	badDoc := model.ExportDocument{
		Format:  model.ExportFormat,
		Version: model.ExportVersion,
		Canvases: []model.CanvasExport{
			{Name: "应回滚", Persons: []model.Person{{ID: "a", Name: "甲"}}},
			{Name: "坏画布", Persons: []model.Person{{ID: "b", Name: "乙", Gender: "invalid"}}},
		},
	}
	status, env = ts.doEnvelope(http.MethodPost, "/api/v1/import", badDoc)
	if status != http.StatusBadRequest || !strings.Contains(env.Message, "性别值不合法") {
		t.Fatalf("bad import = %d %+v", status, env)
	}
	_, _, data = ts.doJSON(http.MethodGet, "/api/v1/canvases", nil)
	var after []canvasResp
	if err := json.Unmarshal(data, &after); err != nil {
		t.Fatal(err)
	}
	if len(after) != 2 {
		t.Fatalf("rollback did not restore canvas count: got %d, want 2", len(after))
	}
}
