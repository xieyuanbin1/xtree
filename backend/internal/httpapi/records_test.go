package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func (ts *testServer) uploadMediaFile(personID, canvasID, filename string, content []byte, title string) (int, apiEnvelope) {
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
	if title != "" {
		if err := mw.WriteField("title", title); err != nil {
			ts.t.Fatal(err)
		}
	}
	if err := mw.Close(); err != nil {
		ts.t.Fatal(err)
	}
	path := "/api/v1/canvases/" + canvasID + "/persons/" + personID + "/media"
	req, err := http.NewRequest("POST", ts.server.URL+path, &buf)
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

type eventResp struct {
	ID        string  `json:"id"`
	PersonID  string  `json:"personId"`
	Type      string  `json:"type"`
	Title     string  `json:"title"`
	EventDate *string `json:"eventDate"`
	Location  *string `json:"location"`
}

type sourceResp struct {
	ID          string  `json:"id"`
	PersonID    string  `json:"personId"`
	SourceType  string  `json:"sourceType"`
	Title       string  `json:"title"`
	Reliability string  `json:"reliability"`
	Provider    *string `json:"provider"`
}

type mediaResp struct {
	ID        string  `json:"id"`
	PersonID  string  `json:"personId"`
	MediaType string  `json:"mediaType"`
	Title     *string `json:"title"`
	URL       string  `json:"url"`
	FileName  *string `json:"fileName"`
	MimeType  *string `json:"mimeType"`
	SizeBytes int64   `json:"sizeBytes"`
}

type fullGraphResp struct {
	Persons       []personResp `json:"persons"`
	Relationships []relResp    `json:"relationships"`
	Events        []eventResp  `json:"events"`
	Sources       []sourceResp `json:"sources"`
	Media         []mediaResp  `json:"media"`
}

func TestRecordsAndMediaHTTP(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()
	p := ts.createPerson(cid, "记录人物")
	base := "/api/v1/canvases/" + cid

	// Events CRUD.
	status, code, data := ts.doJSON("POST", base+"/persons/"+p.ID+"/events", map[string]any{
		"type": "migration", "title": "迁居", "eventDate": "1990-05", "location": "上海", "description": "工作调动",
	})
	if status != 200 || code != 0 {
		t.Fatalf("create event: %d/%d", status, code)
	}
	var ev eventResp
	if err := json.Unmarshal(data, &ev); err != nil {
		t.Fatal(err)
	}
	if ev.PersonID != p.ID || ev.Title != "迁居" || ev.EventDate == nil || *ev.EventDate != "1990-05" {
		t.Fatalf("unexpected event: %+v", ev)
	}
	status, code, _ = ts.doJSON("POST", base+"/persons/"+p.ID+"/events", map[string]any{"type": "bad", "title": "x"})
	if status != 400 || code != 40001 {
		t.Fatalf("invalid event type should fail 400/40001, got %d/%d", status, code)
	}
	status, code, data = ts.doJSON("PATCH", base+"/events/"+ev.ID, map[string]any{
		"type": "career", "title": "任职", "eventDate": "", "location": "", "description": "",
	})
	if status != 200 || code != 0 {
		t.Fatalf("update event: %d/%d", status, code)
	}
	var updatedEvent eventResp
	if err := json.Unmarshal(data, &updatedEvent); err != nil || updatedEvent.Title != "任职" || updatedEvent.EventDate != nil {
		t.Fatalf("event update unexpected: %+v %v", updatedEvent, err)
	}

	// Sources CRUD.
	status, code, data = ts.doJSON("POST", base+"/persons/"+p.ID+"/sources", map[string]any{
		"sourceType": "genealogy", "title": "族谱卷三", "provider": "族人", "reliability": "high", "description": "乾隆年修",
	})
	if status != 200 || code != 0 {
		t.Fatalf("create source: %d/%d", status, code)
	}
	var src sourceResp
	if err := json.Unmarshal(data, &src); err != nil {
		t.Fatal(err)
	}
	if src.PersonID != p.ID || src.SourceType != "genealogy" || src.Reliability != "high" {
		t.Fatalf("unexpected source: %+v", src)
	}
	status, code, _ = ts.doJSON("PATCH", base+"/sources/"+src.ID, map[string]any{
		"sourceType": "oral", "title": "口述", "reliability": "low",
	})
	if status != 200 || code != 0 {
		t.Fatalf("update source: %d/%d", status, code)
	}

	// Media upload: PNG image.
	png := append([]byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a}, make([]byte, 64)...)
	status, env := ts.uploadMediaFile(p.ID, cid, "tomb.png", png, "墓碑照")
	if status != 200 || env.Code != 0 {
		t.Fatalf("upload media png: %d/%d %s", status, env.Code, env.Message)
	}
	var media mediaResp
	if err := json.Unmarshal(env.Data, &media); err != nil {
		t.Fatal(err)
	}
	if media.MediaType != "image" || media.Title == nil || *media.Title != "墓碑照" ||
		!strings.HasPrefix(media.URL, "/uploads/") || !strings.HasSuffix(media.URL, ".png") ||
		media.FileName == nil || *media.FileName != "tomb.png" || media.SizeBytes != int64(len(png)) {
		t.Fatalf("unexpected media response: %+v", media)
	}
	fileName := filepath.Base(media.URL)
	if _, err := os.Stat(filepath.Join(ts.upload, fileName)); err != nil {
		t.Fatalf("uploaded file missing: %v", err)
	}
	resp, err := ts.client.Get(ts.server.URL + media.URL)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.Copy(io.Discard, resp.Body)
	resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("uploaded file not served: %d", resp.StatusCode)
	}

	// Upload PDF document with default title from file name.
	pdf := []byte("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n")
	status, env = ts.uploadMediaFile(p.ID, cid, "scan.pdf", pdf, "")
	if status != 200 || env.Code != 0 {
		t.Fatalf("upload media pdf: %d/%d %s", status, env.Code, env.Message)
	}
	var doc mediaResp
	if err := json.Unmarshal(env.Data, &doc); err != nil {
		t.Fatal(err)
	}
	if doc.MediaType != "document" || doc.Title == nil || *doc.Title != "scan.pdf" ||
		doc.MimeType == nil || *doc.MimeType != "application/pdf" {
		t.Fatalf("unexpected pdf media: %+v", doc)
	}

	// Rename media title.
	status, code, data = ts.doJSON("PATCH", base+"/media/"+media.ID, map[string]any{"title": "新墓碑照"})
	if status != 200 || code != 0 {
		t.Fatalf("rename media: %d/%d", status, code)
	}
	var renamed mediaResp
	if err := json.Unmarshal(data, &renamed); err != nil || renamed.Title == nil || *renamed.Title != "新墓碑照" {
		t.Fatalf("rename media unexpected: %+v %v", renamed, err)
	}

	// Unsupported type and oversized media.
	status, env = ts.uploadMediaFile(p.ID, cid, "note.txt", []byte("plain text"), "")
	if status != 400 || env.Code != 40001 {
		t.Fatalf("txt upload should fail 400/40001, got %d/%d", status, env.Code)
	}
	huge := append([]byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a}, make([]byte, 10<<20+1024)...)
	status, env = ts.uploadMediaFile(p.ID, cid, "huge.png", huge, "")
	if status != 400 || env.Code != 40001 || !strings.Contains(env.Message, "10MB") {
		t.Fatalf("oversized media should fail 400/40001 about 10MB, got %d/%d %q", status, env.Code, env.Message)
	}
	status, env = ts.uploadMediaFile("missing-person", cid, "tomb.png", png, "")
	if status != 404 {
		t.Fatalf("media upload for missing person should 404, got %d/%d %q", status, env.Code, env.Message)
	}
	entries, err := os.ReadDir(ts.upload)
	if err != nil {
		t.Fatal(err)
	}
	// Only the two accepted uploads remain (failed uploads must not leave files).
	if len(entries) != 2 {
		t.Fatalf("expected 2 uploaded files, got %d", len(entries))
	}

	// Graph includes all records.
	status, code, data = ts.doJSON("GET", base+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("get graph: %d/%d", status, code)
	}
	var graph fullGraphResp
	if err := json.Unmarshal(data, &graph); err != nil {
		t.Fatal(err)
	}
	if len(graph.Persons) != 1 || len(graph.Events) != 1 || len(graph.Sources) != 1 || len(graph.Media) != 2 {
		t.Fatalf("graph records unexpected: %+v", graph)
	}

	// Delete media removes DB row and uploaded file.
	status, code, _ = ts.doJSON("DELETE", base+"/media/"+media.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete media: %d/%d", status, code)
	}
	if _, err := os.Stat(filepath.Join(ts.upload, fileName)); !os.IsNotExist(err) {
		t.Fatalf("deleted media file should be removed, err=%v", err)
	}
	status, code, _ = ts.doJSON("DELETE", base+"/media/"+media.ID, nil)
	if status != 404 || code != 40404 {
		t.Fatalf("deleting missing media should 404/40404, got %d/%d", status, code)
	}

	// Delete person cascades remaining records; deleting the person removes the PDF file? DB rows cascade.
	status, code, _ = ts.doJSON("DELETE", base+"/events/"+ev.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete event: %d/%d", status, code)
	}
	status, code, _ = ts.doJSON("DELETE", base+"/sources/"+src.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete source: %d/%d", status, code)
	}
	status, code, _ = ts.doJSON("DELETE", base+"/persons/"+p.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete person: %d/%d", status, code)
	}
	status, code, data = ts.doJSON("GET", base+"/graph", nil)
	if status != 200 || code != 0 {
		t.Fatalf("get graph after delete: %d/%d", status, code)
	}
	var empty fullGraphResp
	if err := json.Unmarshal(data, &empty); err != nil {
		t.Fatal(err)
	}
	if len(empty.Persons) != 0 || len(empty.Events) != 0 || len(empty.Sources) != 0 || len(empty.Media) != 0 {
		t.Fatalf("records should cascade on person delete: %+v", empty)
	}
}
