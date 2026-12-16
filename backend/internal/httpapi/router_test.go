package httpapi

import (
	"bytes"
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
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	uploadDir := t.TempDir()
	srv := httptest.NewServer(NewRouter(service.New(st), uploadDir, "http://localhost:5173"))
	t.Cleanup(srv.Close)
	return &testServer{t: t, server: srv, client: srv.Client(), upload: uploadDir}
}

func (ts *testServer) doJSON(method, path string, body any) (int, int, json.RawMessage) {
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
	return resp.StatusCode, env.Code, env.Data
}

type personResp struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Gender     string  `json:"gender"`
	BirthDate  *string `json:"birthDate"`
	DeathDate  *string `json:"deathDate"`
	IsDeceased bool    `json:"isDeceased"`
	X          float64 `json:"x"`
	Y          float64 `json:"y"`
}

type relResp struct {
	ID           string `json:"id"`
	Type         string `json:"type"`
	FromPersonID string `json:"fromPersonId"`
	ToPersonID   string `json:"toPersonId"`
}

type graphResp struct {
	Persons       []personResp `json:"persons"`
	Relationships []relResp    `json:"relationships"`
}

func (ts *testServer) createPerson(name string) personResp {
	ts.t.Helper()
	status, code, data := ts.doJSON("POST", "/api/v1/persons", map[string]any{"name": name, "gender": "male"})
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

func TestCreatePersonValidation(t *testing.T) {
	ts := newTestServer(t)
	status, code, _ := ts.doJSON("POST", "/api/v1/persons", map[string]any{"name": "   "})
	if status != 400 || code != 40001 {
		t.Fatalf("expected 400/40001, got %d/%d", status, code)
	}
}

func TestGraphPositionsAndDeleteCascade(t *testing.T) {
	ts := newTestServer(t)
	a := ts.createPerson("张三")
	b := ts.createPerson("李四")

	status, code, data := ts.doJSON("GET", "/api/v1/graph", nil)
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

	status, code, _ = ts.doJSON("PATCH", "/api/v1/persons/"+a.ID+"/position", map[string]any{"x": 123.5, "y": 456.25})
	if status != 200 || code != 0 {
		t.Fatalf("update position: %d/%d", status, code)
	}
	status, code, data = ts.doJSON("GET", "/api/v1/persons/"+a.ID, nil)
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
	status, code, _ = ts.doJSON("POST", "/api/v1/relationships", map[string]any{
		"type": "spouse", "fromPersonId": a.ID, "toPersonId": b.ID,
	})
	if status != 200 || code != 0 {
		t.Fatalf("create spouse: %d/%d", status, code)
	}
	c := ts.createPerson("王五")
	status, code, _ = ts.doJSON("POST", "/api/v1/relationships", map[string]any{
		"type": "parent_child", "fromPersonId": a.ID, "toPersonId": c.ID, "parentRole": "father",
	})
	if status != 200 || code != 0 {
		t.Fatalf("create parent_child: %d/%d", status, code)
	}
	// cycle c -> a rejected
	status, code, _ = ts.doJSON("POST", "/api/v1/relationships", map[string]any{
		"type": "parent_child", "fromPersonId": c.ID, "toPersonId": a.ID, "parentRole": "father",
	})
	if status != 400 || code != 40001 {
		t.Fatalf("cycle should be 400/40001, got %d/%d", status, code)
	}

	// delete b: person and its spouse relation gone, parent_child remains
	status, code, _ = ts.doJSON("DELETE", "/api/v1/persons/"+b.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete person: %d/%d", status, code)
	}
	_, _, data = ts.doJSON("GET", "/api/v1/graph", nil)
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
	status, code, _ = ts.doJSON("DELETE", "/api/v1/persons/"+a.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete a: %d/%d", status, code)
	}
	_, _, data = ts.doJSON("GET", "/api/v1/graph", nil)
	if err := json.Unmarshal(data, &g); err != nil {
		t.Fatal(err)
	}
	if len(g.Relationships) != 0 {
		t.Fatalf("expected no relations after cascade, got %+v", g.Relationships)
	}
}

func TestNotFound(t *testing.T) {
	ts := newTestServer(t)
	status, code, _ := ts.doJSON("GET", "/api/v1/persons/missing-id", nil)
	if status != 404 || code != 40404 {
		t.Fatalf("person not found: %d/%d", status, code)
	}
	status, code, _ = ts.doJSON("PATCH", "/api/v1/relationships/missing-id", map[string]any{"isDivorced": true})
	if status != 404 || code != 40404 {
		t.Fatalf("relationship not found: %d/%d", status, code)
	}
	status, code, _ = ts.doJSON("DELETE", "/api/v1/relationships/missing-id", nil)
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
	p := ts.createPerson("张三")

	for _, body := range []any{
		map[string]any{},
		map[string]any{"x": 10},
		map[string]any{"y": 20},
		json.RawMessage("null"),
	} {
		status, code, _ := ts.doJSON("PATCH", "/api/v1/persons/"+p.ID+"/position", body)
		if status != 400 || code != 40001 {
			t.Fatalf("body %#v: expected 400/40001, got %d/%d", body, status, code)
		}
	}

	status, code, data := ts.doJSON("PATCH", "/api/v1/persons/"+p.ID+"/position", map[string]any{"x": 12.5, "y": -34.75})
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
