package httpapi

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"xtree/backend/internal/service"
	"xtree/backend/internal/store"
)

type testServer struct {
	t      *testing.T
	server *httptest.Server
	client *http.Client
	upload string
}

type apiEnvelope struct {
	Code    int             `json:"code"`
	Message string          `json:"message"`
	Data    json.RawMessage `json:"data"`
}

func newTestServer(t *testing.T) *testServer {
	t.Helper()
	return newTestServerAt(t, filepath.Join(t.TempDir(), "test.db"))
}

func newTestServerAt(t *testing.T, dbPath string) *testServer {
	t.Helper()
	st, err := store.Open(dbPath)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	uploadDir := t.TempDir()
	srv := httptest.NewServer(NewRouter(service.New(st), uploadDir, "http://localhost:5173", ""))
	t.Cleanup(srv.Close)
	return &testServer{t: t, server: srv, client: srv.Client(), upload: uploadDir}
}

func (ts *testServer) doJSON(method, path string, body any) (int, int, json.RawMessage) {
	ts.t.Helper()
	status, env := ts.doEnvelope(method, path, body)
	return status, env.Code, env.Data
}

func (ts *testServer) doEnvelope(method, path string, body any) (int, apiEnvelope) {
	ts.t.Helper()
	var reader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			ts.t.Fatal(err)
		}
		reader = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, ts.server.URL+path, reader)
	if err != nil {
		ts.t.Fatal(err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := ts.client.Do(req)
	if err != nil {
		ts.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		ts.t.Fatal(err)
	}
	var env apiEnvelope
	if err := json.Unmarshal(raw, &env); err != nil {
		ts.t.Fatalf("decode response %q: %v", raw, err)
	}
	return resp.StatusCode, env
}

func (ts *testServer) doRaw(method, path, body string) (int, apiEnvelope) {
	ts.t.Helper()
	req, err := http.NewRequest(method, ts.server.URL+path, strings.NewReader(body))
	if err != nil {
		ts.t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := ts.client.Do(req)
	if err != nil {
		ts.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		ts.t.Fatal(err)
	}
	var env apiEnvelope
	if err := json.Unmarshal(raw, &env); err != nil {
		ts.t.Fatalf("decode response %q: %v", raw, err)
	}
	return resp.StatusCode, env
}

func (ts *testServer) doStatus(method, path string) int {
	ts.t.Helper()
	req, err := http.NewRequest(method, ts.server.URL+path, nil)
	if err != nil {
		ts.t.Fatal(err)
	}
	resp, err := ts.client.Do(req)
	if err != nil {
		ts.t.Fatal(err)
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode
}

type canvasResp struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type personResp struct {
	ID             string  `json:"id"`
	CanvasID       string  `json:"canvasId"`
	Name           string  `json:"name"`
	Gender         string  `json:"gender"`
	BirthDate      *string `json:"birthDate"`
	BirthCalendar  string  `json:"birthCalendar"`
	BirthLeapMonth bool    `json:"birthLeapMonth"`
	DeathDate      *string `json:"deathDate"`
	IsDeceased     bool    `json:"isDeceased"`
	X              float64 `json:"x"`
	Y              float64 `json:"y"`
}

type relResp struct {
	ID           string `json:"id"`
	CanvasID     string `json:"canvasId"`
	Type         string `json:"type"`
	FromPersonID string `json:"fromPersonId"`
	ToPersonID   string `json:"toPersonId"`
}

type graphResp struct {
	Persons       []personResp `json:"persons"`
	Relationships []relResp    `json:"relationships"`
}

func (ts *testServer) listCanvases() []canvasResp {
	ts.t.Helper()
	status, code, data := ts.doJSON("GET", "/api/v1/canvases", nil)
	if status != 200 || code != 0 {
		ts.t.Fatalf("list canvases: status=%d code=%d", status, code)
	}
	var canvases []canvasResp
	if err := json.Unmarshal(data, &canvases); err != nil {
		ts.t.Fatal(err)
	}
	return canvases
}

func (ts *testServer) defaultCanvasID() string {
	ts.t.Helper()
	canvases := ts.listCanvases()
	if len(canvases) == 0 {
		ts.t.Fatal("no canvas available")
	}
	return canvases[0].ID
}

func (ts *testServer) createCanvas(name string) canvasResp {
	ts.t.Helper()
	status, code, data := ts.doJSON("POST", "/api/v1/canvases", map[string]any{"name": name})
	if status != 200 || code != 0 {
		ts.t.Fatalf("create canvas %s: status=%d code=%d", name, status, code)
	}
	var c canvasResp
	if err := json.Unmarshal(data, &c); err != nil {
		ts.t.Fatal(err)
	}
	return c
}

func (ts *testServer) createPerson(canvasID, name string) personResp {
	ts.t.Helper()
	status, code, data := ts.doJSON("POST", "/api/v1/canvases/"+canvasID+"/persons", map[string]any{"name": name, "gender": "male"})
	if status != 200 || code != 0 {
		ts.t.Fatalf("create person %s: status=%d code=%d", name, status, code)
	}
	var p personResp
	if err := json.Unmarshal(data, &p); err != nil {
		ts.t.Fatal(err)
	}
	return p
}

func TestHealth(t *testing.T) {
	ts := newTestServer(t)
	status, code, _ := ts.doJSON("GET", "/api/v1/health", nil)
	if status != 200 || code != 0 {
		t.Fatalf("health: status=%d code=%d", status, code)
	}
}

func TestCanvasAPI(t *testing.T) {
	ts := newTestServer(t)

	canvases := ts.listCanvases()
	if len(canvases) != 1 || canvases[0].Name != "我的画布" {
		t.Fatalf("expected default canvas, got %+v", canvases)
	}
	defaultID := canvases[0].ID

	created := ts.createCanvas("  测试画布  ")
	if created.Name != "测试画布" || created.ID == "" || created.CreatedAt == "" || created.UpdatedAt == "" {
		t.Fatalf("unexpected created canvas: %+v", created)
	}

	status, code, data := ts.doJSON("PATCH", "/api/v1/canvases/"+created.ID, map[string]any{"name": "  改名  "})
	if status != 200 || code != 0 {
		t.Fatalf("rename canvas: %d/%d", status, code)
	}
	var renamed canvasResp
	if err := json.Unmarshal(data, &renamed); err != nil {
		t.Fatal(err)
	}
	if renamed.Name != "改名" || renamed.ID != created.ID {
		t.Fatalf("unexpected renamed canvas: %+v", renamed)
	}

	for _, bad := range []string{"", "   ", strings.Repeat("字", 51)} {
		status, code, _ = ts.doJSON("POST", "/api/v1/canvases", map[string]any{"name": bad})
		if status != 400 || code != 40001 {
			t.Fatalf("bad canvas name %q: expected 400/40001, got %d/%d", bad, status, code)
		}
		status, env := ts.doEnvelope("PATCH", "/api/v1/canvases/"+created.ID, map[string]any{"name": bad})
		if status != 400 || env.Code != 40001 || env.Message != "请输入画布名称（1-50个字符）" {
			t.Fatalf("bad rename %q: got %d %+v", bad, status, env)
		}
	}

	// malformed JSON body
	status, env := ts.doRaw("POST", "/api/v1/canvases", "{")
	if status != 400 || env.Code != 40001 || env.Message != "请求参数格式错误" {
		t.Fatalf("malformed body: got %d %+v", status, env)
	}
	status, env = ts.doRaw("PATCH", "/api/v1/canvases/"+created.ID, "{")
	if status != 400 || env.Code != 40001 || env.Message != "请求参数格式错误" {
		t.Fatalf("malformed rename body: got %d %+v", status, env)
	}

	// nonexistent canvas
	status, env = ts.doEnvelope("PATCH", "/api/v1/canvases/missing", map[string]any{"name": "有效名称"})
	if status != 404 || env.Code != 40404 || env.Message != "画布不存在" {
		t.Fatalf("rename missing canvas: got %d %+v", status, env)
	}
	status, env = ts.doEnvelope("DELETE", "/api/v1/canvases/missing", nil)
	if status != 404 || env.Code != 40404 || env.Message != "画布不存在" {
		t.Fatalf("delete missing canvas: got %d %+v", status, env)
	}

	// delete created canvas succeeds (default remains)
	status, code, data = ts.doJSON("DELETE", "/api/v1/canvases/"+created.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete canvas: %d/%d", status, code)
	}
	var deleted struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(data, &deleted); err != nil {
		t.Fatal(err)
	}
	if deleted.ID != created.ID {
		t.Fatalf("unexpected delete response: %+v", deleted)
	}
	canvases = ts.listCanvases()
	if len(canvases) != 1 || canvases[0].ID != defaultID {
		t.Fatalf("expected only default canvas after delete, got %+v", canvases)
	}
}

func TestDeleteCanvasGuardAndCascade(t *testing.T) {
	ts := newTestServer(t)
	defaultID := ts.defaultCanvasID()

	// last canvas cannot be deleted
	status, env := ts.doEnvelope("DELETE", "/api/v1/canvases/"+defaultID, nil)
	if status != 400 || env.Code != 40001 || env.Message != "至少保留一个画布" {
		t.Fatalf("delete last canvas: got %d %+v", status, env)
	}
	status, env = ts.doEnvelope("DELETE", "/api/v1/canvases/no-such-canvas", nil)
	if status != 404 || env.Code != 40404 || env.Message != "画布不存在" {
		t.Fatalf("delete missing canvas while last: got %d %+v", status, env)
	}

	a1 := ts.createPerson(defaultID, "A1")
	a2 := ts.createPerson(defaultID, "A2")
	status, code, _ := ts.doJSON("POST", "/api/v1/canvases/"+defaultID+"/relationships", map[string]any{
		"type": "spouse", "fromPersonId": a1.ID, "toPersonId": a2.ID,
	})
	if status != 200 || code != 0 {
		t.Fatalf("create relationship: %d/%d", status, code)
	}

	cvB := ts.createCanvas("画布B")
	b1 := ts.createPerson(cvB.ID, "B1")

	status, code, _ = ts.doJSON("DELETE", "/api/v1/canvases/"+defaultID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete default canvas: %d/%d", status, code)
	}
	// deleted canvas and its data are no longer accessible
	status, env = ts.doEnvelope("GET", "/api/v1/canvases/"+defaultID+"/graph", nil)
	if status != 404 || env.Code != 40404 || env.Message != "画布不存在" {
		t.Fatalf("deleted canvas graph: got %d %+v", status, env)
	}
	status, env = ts.doEnvelope("GET", "/api/v1/canvases/"+defaultID+"/persons/"+a1.ID, nil)
	if status != 404 || env.Code != 40404 {
		t.Fatalf("deleted canvas person: got %d %+v", status, env)
	}
	// other canvas is intact
	canvases := ts.listCanvases()
	if len(canvases) != 1 || canvases[0].ID != cvB.ID {
		t.Fatalf("expected canvas B only, got %+v", canvases)
	}
	status, code, data := ts.doJSON("GET", "/api/v1/canvases/"+cvB.ID+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("canvas B graph: %d/%d", status, code)
	}
	var g graphResp
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.Persons) != 1 || g.Persons[0].ID != b1.ID || len(g.Relationships) != 0 {
		t.Fatalf("unexpected canvas B graph: %+v", g)
	}
}

func TestOldRoutesRemoved(t *testing.T) {
	ts := newTestServer(t)
	for _, tc := range []struct{ method, path string }{
		{"GET", "/api/v1/graph"},
		{"POST", "/api/v1/persons"},
		{"GET", "/api/v1/persons/x"},
		{"PUT", "/api/v1/persons/x"},
		{"PATCH", "/api/v1/persons/x/position"},
		{"DELETE", "/api/v1/persons/x"},
		{"GET", "/api/v1/relationships"},
		{"POST", "/api/v1/relationships"},
		{"PATCH", "/api/v1/relationships/x"},
		{"DELETE", "/api/v1/relationships/x"},
	} {
		if got := ts.doStatus(tc.method, tc.path); got != 404 {
			t.Fatalf("%s %s expected 404, got %d", tc.method, tc.path, got)
		}
	}
}

func TestCanvasIsolationHTTP(t *testing.T) {
	ts := newTestServer(t)
	aID := ts.defaultCanvasID()
	cvB := ts.createCanvas("画布B")
	bID := cvB.ID

	a1 := ts.createPerson(aID, "A1")
	a2 := ts.createPerson(aID, "A2")
	status, code, data := ts.doJSON("POST", "/api/v1/canvases/"+aID+"/relationships", map[string]any{
		"type": "spouse", "fromPersonId": a1.ID, "toPersonId": a2.ID,
	})
	if status != 200 || code != 0 {
		t.Fatalf("create A relation: %d/%d", status, code)
	}
	var rel relResp
	if err := json.Unmarshal(data, &rel); err != nil {
		t.Fatal(err)
	}
	b1 := ts.createPerson(bID, "B1")

	// B graph/list do not show A data
	status, code, data = ts.doJSON("GET", "/api/v1/canvases/"+bID+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("graph B: %d/%d", status, code)
	}
	var g graphResp
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.Persons) != 1 || g.Persons[0].ID != b1.ID || len(g.Relationships) != 0 {
		t.Fatalf("canvas B graph leaked A data: %+v", g)
	}
	status, code, data = ts.doJSON("GET", "/api/v1/canvases/"+bID+"/relationships", nil)
	if status != 200 || code != 0 {
		t.Fatalf("list rels B: %d/%d", status, code)
	}
	var rels []relResp
	if err := json.Unmarshal(data, &rels); err != nil {
		t.Fatal(err)
	}
	if len(rels) != 0 {
		t.Fatalf("canvas B relationships leaked: %+v", rels)
	}

	// Access A person through B paths -> 404
	for _, tc := range []struct {
		method string
		path   string
		body   any
	}{
		{"GET", "/api/v1/canvases/" + bID + "/persons/" + a1.ID, nil},
		{"PUT", "/api/v1/canvases/" + bID + "/persons/" + a1.ID, map[string]any{"name": "X", "gender": "male"}},
		{"PATCH", "/api/v1/canvases/" + bID + "/persons/" + a1.ID + "/position", map[string]any{"x": 1, "y": 2}},
		{"DELETE", "/api/v1/canvases/" + bID + "/persons/" + a1.ID, nil},
	} {
		status, env := ts.doEnvelope(tc.method, tc.path, tc.body)
		if status != 404 || env.Code != 40404 || env.Message != "人物不存在" {
			t.Fatalf("%s %s: got %d %+v", tc.method, tc.path, status, env)
		}
	}

	// Cross-canvas relationship creation -> 400
	status, env := ts.doEnvelope("POST", "/api/v1/canvases/"+bID+"/relationships", map[string]any{
		"type": "spouse", "fromPersonId": a1.ID, "toPersonId": b1.ID,
	})
	if status != 400 || env.Code != 40001 || env.Message != "关联人物不存在" {
		t.Fatalf("cross-canvas create relationship: got %d %+v", status, env)
	}
	// Cross-canvas relationship update/delete -> 404
	status, env = ts.doEnvelope("PATCH", "/api/v1/canvases/"+bID+"/relationships/"+rel.ID, map[string]any{"isDivorced": true})
	if status != 404 || env.Code != 40404 {
		t.Fatalf("cross-canvas update relationship: got %d %+v", status, env)
	}
	status, env = ts.doEnvelope("DELETE", "/api/v1/canvases/"+bID+"/relationships/"+rel.ID, nil)
	if status != 404 || env.Code != 40404 {
		t.Fatalf("cross-canvas delete relationship: got %d %+v", status, env)
	}

	// A still intact
	status, code, data = ts.doJSON("GET", "/api/v1/canvases/"+aID+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("graph A: %d/%d", status, code)
	}
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.Persons) != 2 || len(g.Relationships) != 1 {
		t.Fatalf("canvas A data should remain: %+v", g)
	}
}

func TestNonexistentCanvasHTTP(t *testing.T) {
	ts := newTestServer(t)
	for _, tc := range []struct{ method, path string }{
		{"GET", "/api/v1/canvases/missing/graph"},
		{"POST", "/api/v1/canvases/missing/persons"},
		{"GET", "/api/v1/canvases/missing/relationships"},
		{"POST", "/api/v1/canvases/missing/relationships"},
	} {
		var body any
		if tc.method == "POST" {
			body = map[string]any{"name": "X"}
		}
		status, env := ts.doEnvelope(tc.method, tc.path, body)
		if status != 404 || env.Code != 40404 || env.Message != "画布不存在" {
			t.Fatalf("%s %s: got %d %+v", tc.method, tc.path, status, env)
		}
	}
}

func TestCreatePersonValidation(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()
	status, code, _ := ts.doJSON("POST", "/api/v1/canvases/"+cid+"/persons", map[string]any{"name": "   "})
	if status != 400 || code != 40001 {
		t.Fatalf("expected 400/40001, got %d/%d", status, code)
	}
}

func TestGraphPositionsAndDeleteCascade(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()
	a := ts.createPerson(cid, "张三")
	b := ts.createPerson(cid, "李四")

	status, code, data := ts.doJSON("GET", "/api/v1/canvases/"+cid+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("graph: %d/%d", status, code)
	}
	var g graphResp
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.Persons) != 2 || len(g.Relationships) != 0 {
		t.Fatalf("unexpected graph: %+v", g)
	}

	status, code, _ = ts.doJSON("PATCH", "/api/v1/canvases/"+cid+"/persons/"+a.ID+"/position", map[string]any{"x": 123.5, "y": 456.25})
	if status != 200 || code != 0 {
		t.Fatalf("update position: %d/%d", status, code)
	}
	status, code, data = ts.doJSON("GET", "/api/v1/canvases/"+cid+"/persons/"+a.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("get person: %d/%d", status, code)
	}
	var got personResp
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.X != 123.5 || got.Y != 456.25 {
		t.Fatalf("position not updated: %+v", got)
	}

	// create spouse a-b and parent_child a-c
	status, code, _ = ts.doJSON("POST", "/api/v1/canvases/"+cid+"/relationships", map[string]any{
		"type": "spouse", "fromPersonId": a.ID, "toPersonId": b.ID,
	})
	if status != 200 || code != 0 {
		t.Fatalf("create spouse: %d/%d", status, code)
	}
	c := ts.createPerson(cid, "王五")
	status, code, _ = ts.doJSON("POST", "/api/v1/canvases/"+cid+"/relationships", map[string]any{
		"type": "parent_child", "fromPersonId": a.ID, "toPersonId": c.ID, "parentRole": "father",
	})
	if status != 200 || code != 0 {
		t.Fatalf("create parent_child: %d/%d", status, code)
	}
	// cycle c -> a rejected
	status, code, _ = ts.doJSON("POST", "/api/v1/canvases/"+cid+"/relationships", map[string]any{
		"type": "parent_child", "fromPersonId": c.ID, "toPersonId": a.ID, "parentRole": "father",
	})
	if status != 400 || code != 40001 {
		t.Fatalf("cycle should be 400/40001, got %d/%d", status, code)
	}

	// delete b: person and its spouse relation gone, parent_child remains
	status, code, _ = ts.doJSON("DELETE", "/api/v1/canvases/"+cid+"/persons/"+b.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete person: %d/%d", status, code)
	}
	_, _, data = ts.doJSON("GET", "/api/v1/canvases/"+cid+"/graph", nil)
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.Persons) != 2 {
		t.Fatalf("expected 2 persons after delete, got %d", len(g.Persons))
	}
	if len(g.Relationships) != 1 || g.Relationships[0].Type != "parent_child" {
		t.Fatalf("expected only parent_child relation, got %+v", g.Relationships)
	}
	for _, p := range g.Persons {
		if p.ID == b.ID {
			t.Fatalf("deleted person still present")
		}
	}

	// delete a: all remaining relations gone
	status, code, _ = ts.doJSON("DELETE", "/api/v1/canvases/"+cid+"/persons/"+a.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete a: %d/%d", status, code)
	}
	_, _, data = ts.doJSON("GET", "/api/v1/canvases/"+cid+"/graph", nil)
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.Relationships) != 0 {
		t.Fatalf("expected no relations after cascade, got %+v", g.Relationships)
	}
}

func TestRelationshipValidationHTTP(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()
	a := ts.createPerson(cid, "A")
	b := ts.createPerson(cid, "B")
	child := ts.createPerson(cid, "C")

	// date validation
	status, env := ts.doEnvelope("POST", "/api/v1/canvases/"+cid+"/relationships", map[string]any{
		"type": "spouse", "fromPersonId": a.ID, "toPersonId": b.ID, "marriageDate": "2099-01-01",
	})
	if status != 400 || env.Code != 40001 || !strings.Contains(env.Message, "结婚日期") {
		t.Fatalf("future marriage date: got %d %+v", status, env)
	}
	// role uniqueness
	status, code, _ := ts.doJSON("POST", "/api/v1/canvases/"+cid+"/relationships", map[string]any{
		"type": "parent_child", "fromPersonId": a.ID, "toPersonId": child.ID, "parentRole": "father",
	})
	if status != 200 || code != 0 {
		t.Fatalf("create father: %d/%d", status, code)
	}
	status, env = ts.doEnvelope("POST", "/api/v1/canvases/"+cid+"/relationships", map[string]any{
		"type": "parent_child", "fromPersonId": b.ID, "toPersonId": child.ID, "parentRole": "father",
	})
	if status != 400 || env.Code != 40001 || !strings.Contains(env.Message, "生父") {
		t.Fatalf("role duplicate: got %d %+v", status, env)
	}
}

func TestNotFound(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()
	status, code, _ := ts.doJSON("GET", "/api/v1/canvases/"+cid+"/persons/missing-id", nil)
	if status != 404 || code != 40404 {
		t.Fatalf("person not found: %d/%d", status, code)
	}
	status, code, _ = ts.doJSON("PATCH", "/api/v1/canvases/"+cid+"/relationships/missing-id", map[string]any{"isDivorced": true})
	if status != 404 || code != 40404 {
		t.Fatalf("relationship not found: %d/%d", status, code)
	}
	status, code, _ = ts.doJSON("DELETE", "/api/v1/canvases/"+cid+"/relationships/missing-id", nil)
	if status != 404 || code != 40404 {
		t.Fatalf("delete relationship not found: %d/%d", status, code)
	}
}

func (ts *testServer) uploadFile(filename string, content []byte) (int, apiEnvelope) {
	ts.t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	fw, err := mw.CreateFormFile("file", filename)
	if err != nil {
		ts.t.Fatal(err)
	}
	if _, err := fw.Write(content); err != nil {
		ts.t.Fatal(err)
	}
	if err := mw.Close(); err != nil {
		ts.t.Fatal(err)
	}
	req, err := http.NewRequest("POST", ts.server.URL+"/api/v1/uploads/avatar", &buf)
	if err != nil {
		ts.t.Fatal(err)
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err := ts.client.Do(req)
	if err != nil {
		ts.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		ts.t.Fatal(err)
	}
	var env apiEnvelope
	if err := json.Unmarshal(raw, &env); err != nil {
		ts.t.Fatalf("decode upload response %q: %v", raw, err)
	}
	return resp.StatusCode, env
}

func TestUpdatePositionValidation(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()
	p := ts.createPerson(cid, "张三")

	for _, body := range []any{
		map[string]any{},
		map[string]any{"x": 10},
		map[string]any{"y": 20},
		json.RawMessage("null"),
	} {
		status, code, _ := ts.doJSON("PATCH", "/api/v1/canvases/"+cid+"/persons/"+p.ID+"/position", body)
		if status != 400 || code != 40001 {
			t.Fatalf("body %#v: expected 400/40001, got %d/%d", body, status, code)
		}
	}

	status, code, data := ts.doJSON("PATCH", "/api/v1/canvases/"+cid+"/persons/"+p.ID+"/position", map[string]any{"x": 12.5, "y": -34.75})
	if status != 200 || code != 0 {
		t.Fatalf("valid position update: %d/%d", status, code)
	}
	var got personResp
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.X != 12.5 || got.Y != -34.75 {
		t.Fatalf("position not updated: %+v", got)
	}
}

func TestPersonBirthCalendarHTTP(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()

	// 未传历法字段时默认公历、非闰月。
	created := ts.createPerson(cid, "默认公历")
	if created.BirthCalendar != "solar" || created.BirthLeapMonth {
		t.Fatalf("default birth calendar fields unexpected: %+v", created)
	}
	status, code, data := ts.doJSON("GET", "/api/v1/canvases/"+cid+"/persons/"+created.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("get default person: %d/%d", status, code)
	}
	var got personResp
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.BirthCalendar != "solar" || got.BirthLeapMonth {
		t.Fatalf("get default person fields unexpected: %+v", got)
	}

	// 创建农历闰月人物并检查 GET/Graph 往返。
	status, code, data = ts.doJSON("POST", "/api/v1/canvases/"+cid+"/persons", map[string]any{
		"name": "农历闰月", "gender": "female",
		"birthDate": "2020-04-01", "birthCalendar": "lunar", "birthLeapMonth": true,
	})
	if status != 200 || code != 0 {
		t.Fatalf("create lunar person: %d/%d", status, code)
	}
	var lunar personResp
	if err := json.Unmarshal(data, &lunar); err != nil {
		t.Fatal(err)
	}
	if lunar.BirthDate == nil || *lunar.BirthDate != "2020-04-01" || lunar.BirthCalendar != "lunar" || !lunar.BirthLeapMonth {
		t.Fatalf("lunar create response unexpected: %+v", lunar)
	}
	status, code, data = ts.doJSON("GET", "/api/v1/canvases/"+cid+"/persons/"+lunar.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("get lunar person: %d/%d", status, code)
	}
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.BirthDate == nil || *got.BirthDate != "2020-04-01" || got.BirthCalendar != "lunar" || !got.BirthLeapMonth {
		t.Fatalf("lunar get response unexpected: %+v", got)
	}
	status, code, data = ts.doJSON("GET", "/api/v1/canvases/"+cid+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("graph: %d/%d", status, code)
	}
	var g graphResp
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, p := range g.Persons {
		if p.ID == lunar.ID {
			found = true
			if p.BirthCalendar != "lunar" || !p.BirthLeapMonth || p.BirthDate == nil || *p.BirthDate != "2020-04-01" {
				t.Fatalf("graph lunar fields unexpected: %+v", p)
			}
		}
	}
	if !found {
		t.Fatalf("lunar person missing from graph: %+v", g.Persons)
	}

	// 更新为农历闰月并再切回公历。
	toUpdate := ts.createPerson(cid, "待更新历法")
	status, code, data = ts.doJSON("PUT", "/api/v1/canvases/"+cid+"/persons/"+toUpdate.ID, map[string]any{
		"name": "待更新历法", "gender": "male",
		"birthDate": "1990-05-08", "birthCalendar": "lunar", "birthLeapMonth": true,
	})
	if status != 200 || code != 0 {
		t.Fatalf("update to lunar: %d/%d", status, code)
	}
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.BirthCalendar != "lunar" || !got.BirthLeapMonth || got.BirthDate == nil || *got.BirthDate != "1990-05-08" {
		t.Fatalf("update lunar response unexpected: %+v", got)
	}
	status, code, data = ts.doJSON("PUT", "/api/v1/canvases/"+cid+"/persons/"+toUpdate.ID, map[string]any{
		"name": "待更新历法", "gender": "male",
		"birthDate": "1990-06-30", "birthCalendar": "solar", "birthLeapMonth": false,
	})
	if status != 200 || code != 0 {
		t.Fatalf("update back to solar: %d/%d", status, code)
	}
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.BirthCalendar != "solar" || got.BirthLeapMonth || got.BirthDate == nil || *got.BirthDate != "1990-06-30" {
		t.Fatalf("update solar response unexpected: %+v", got)
	}

	// 农历死亡日期不早于换算后的公历出生日期可保存。
	status, code, data = ts.doJSON("POST", "/api/v1/canvases/"+cid+"/persons", map[string]any{
		"name": "同日死亡", "gender": "male",
		"birthDate": "2020-04-01", "birthCalendar": "lunar", "birthLeapMonth": true, "deathDate": "2020-05-23",
	})
	if status != 200 || code != 0 {
		t.Fatalf("lunar birth same day death: %d/%d", status, code)
	}

	// 校验失败返回 400/40001。
	bad := []struct {
		name string
		body map[string]any
		want string
	}{
		{"invalid calendar", map[string]any{"name": "A", "birthCalendar": "mars"}, "出生历法不合法"},
		{"solar leap", map[string]any{"name": "A", "birthCalendar": "solar", "birthLeapMonth": true}, "公历生日不能设置闰月"},
		{"lunar empty leap", map[string]any{"name": "A", "birthCalendar": "lunar", "birthLeapMonth": true}, "未填写出生日期时不能设置闰月"},
		{"lunar leap year precision", map[string]any{"name": "A", "birthCalendar": "lunar", "birthDate": "2020", "birthLeapMonth": true}, "农历闰月仅支持月或日精度"},
		{"lunar nonexistent leap", map[string]any{"name": "A", "birthCalendar": "lunar", "birthDate": "2024-01-01", "birthLeapMonth": true}, "该年没有闰正月"},
		{"lunar small month day 30", map[string]any{"name": "A", "birthCalendar": "lunar", "birthDate": "2024-01-30"}, "农历该月没有三十日"},
		{"lunar future", map[string]any{"name": "A", "birthCalendar": "lunar", "birthDate": "2099-01-01"}, "出生日期不能晚于今天"},
		{"lunar invalid format", map[string]any{"name": "A", "birthCalendar": "lunar", "birthDate": "2020/01"}, "农历日期格式不正确"},
		{"lunar out of range", map[string]any{"name": "A", "birthCalendar": "lunar", "birthDate": "0000"}, "超出支持范围"},
		{"lunar death before birth", map[string]any{
			"name": "A", "birthCalendar": "lunar", "birthDate": "2020-04-01", "birthLeapMonth": true, "deathDate": "2020-05-22",
		}, "死亡日期不能早于出生日期"},
	}
	for _, c := range bad {
		status, env := ts.doEnvelope("POST", "/api/v1/canvases/"+cid+"/persons", c.body)
		if status != 400 || env.Code != 40001 || !strings.Contains(env.Message, c.want) {
			t.Fatalf("%s: got %d %+v; want 400/40001 containing %q", c.name, status, env, c.want)
		}
	}
}

func TestOldMultiCanvasMigrationHTTP(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old-multi.db")
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`
CREATE TABLE canvases (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE persons (
  id TEXT PRIMARY KEY,
  canvas_id TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  avatar_url TEXT,
  gender TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male','female','unknown')),
  birth_date TEXT,
  death_date TEXT,
  is_deceased INTEGER NOT NULL DEFAULT 0,
  address TEXT,
  occupation TEXT,
  pos_x REAL NOT NULL DEFAULT 0,
  pos_y REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT INTO canvases (id, name, created_at, updated_at)
VALUES ('c-old', '旧画布', '2025-01-01T00:00:00Z', '2025-01-01T00:00:00Z');
INSERT INTO persons (id, canvas_id, name, gender, birth_date, death_date, is_deceased, pos_x, pos_y, created_at, updated_at)
VALUES ('p-old', 'c-old', '旧人物', 'male', '1950-01', '2021-03-04', 1, 12.5, -34.75, '2025-01-01T00:00:00Z', '2025-01-02T00:00:00Z');`); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}

	ts := newTestServerAt(t, path)
	status, code, data := ts.doJSON("GET", "/api/v1/canvases/c-old/persons/p-old", nil)
	if status != 200 || code != 0 {
		t.Fatalf("get migrated person: %d/%d", status, code)
	}
	var got personResp
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.Name != "旧人物" || got.BirthDate == nil || *got.BirthDate != "1950-01" ||
		got.DeathDate == nil || *got.DeathDate != "2021-03-04" || !got.IsDeceased ||
		got.BirthCalendar != "solar" || got.BirthLeapMonth || got.X != 12.5 || got.Y != -34.75 {
		t.Fatalf("migrated person response unexpected: %+v", got)
	}

	status, code, data = ts.doJSON("PUT", "/api/v1/canvases/c-old/persons/p-old", map[string]any{
		"name": "旧人物", "gender": "male",
		"birthDate": "2020-04-01", "birthCalendar": "lunar", "birthLeapMonth": true,
		"deathDate": "2021-03-04", "isDeceased": true,
	})
	if status != 200 || code != 0 {
		t.Fatalf("update migrated person: %d/%d", status, code)
	}
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if got.BirthCalendar != "lunar" || !got.BirthLeapMonth {
		t.Fatalf("migrated person lunar update unexpected: %+v", got)
	}
}

func TestUploadAvatar(t *testing.T) {
	ts := newTestServer(t)
	png := append([]byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a}, make([]byte, 64)...)
	status, env := ts.uploadFile("avatar.png", png)
	if status != 200 || env.Code != 0 {
		t.Fatalf("upload png: %d/%d %s", status, env.Code, env.Message)
	}
	var out struct {
		URL string `json:"url"`
	}
	if err := json.Unmarshal(env.Data, &out); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(out.URL, "/uploads/") || !strings.HasSuffix(out.URL, ".png") {
		t.Fatalf("unexpected upload url: %q", out.URL)
	}

	status, env = ts.uploadFile("note.txt", []byte("hello, this is plain text"))
	if status != 400 || env.Code != 40001 {
		t.Fatalf("upload text should fail 400/40001, got %d/%d", status, env.Code)
	}

	oversized := append([]byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a}, make([]byte, 2<<20)...)
	status, env = ts.uploadFile("big.png", oversized)
	if status != 400 || env.Code != 40001 || !strings.Contains(env.Message, "2MB") {
		t.Fatalf("oversized upload should fail 400/40001 about 2MB, got %d/%d %q", status, env.Code, env.Message)
	}
	tooLarge := append([]byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a}, make([]byte, 2<<20+64<<10)...)
	status, env = ts.uploadFile("huge.png", tooLarge)
	if status != 400 || env.Code != 40001 || !strings.Contains(env.Message, "2MB") {
		t.Fatalf("huge upload should fail 400/40001 about 2MB, got %d/%d %q", status, env.Code, env.Message)
	}
}
