package httpapi

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"xtree/backend/internal/model"
)

func (ts *testServer) uploadZip(path string, body []byte) (int, []byte) {
	ts.t.Helper()
	req, err := http.NewRequest(http.MethodPost, ts.server.URL+path, bytes.NewReader(body))
	if err != nil {
		ts.t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/zip")
	resp, err := ts.client.Do(req)
	if err != nil {
		ts.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		ts.t.Fatal(err)
	}
	return resp.StatusCode, raw
}

func makeZip(t *testing.T, entries map[string][]byte) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, data := range entries {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write(data); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func readZip(t *testing.T, raw []byte) map[string][]byte {
	t.Helper()
	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatalf("open zip: %v", err)
	}
	out := map[string][]byte{}
	for _, f := range zr.File {
		rc, err := f.Open()
		if err != nil {
			t.Fatal(err)
		}
		data, err := io.ReadAll(rc)
		_ = rc.Close()
		if err != nil {
			t.Fatal(err)
		}
		out[f.Name] = data
	}
	return out
}

func decodeEnvelope(t *testing.T, raw []byte) apiEnvelope {
	t.Helper()
	var env apiEnvelope
	if err := json.Unmarshal(raw, &env); err != nil {
		t.Fatalf("decode envelope %q: %v", raw, err)
	}
	return env
}

func strPtr(v string) *string { return &v }

func TestExportImportZipHTTP(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()

	// Person with an avatar file on disk.
	avatarName := "avatar-zip.png"
	avatarData := []byte("avatar-png-bytes")
	if err := os.WriteFile(filepath.Join(ts.upload, avatarName), avatarData, 0o644); err != nil {
		t.Fatal(err)
	}
	status, code, data := ts.doJSON(http.MethodPost, "/api/v1/canvases/"+cid+"/persons", map[string]any{
		"name": "ZIP人物", "gender": "male", "avatarUrl": "/uploads/" + avatarName, "x": 12, "y": 34,
	})
	if status != 200 || code != 0 {
		t.Fatalf("create person: %d/%d", status, code)
	}
	var p personResp
	if err := json.Unmarshal(data, &p); err != nil {
		t.Fatal(err)
	}

	// Media upload creates a real file and record.
	mediaData := []byte("%PDF-1.4 zip-media")
	status, env := ts.uploadMediaFile(p.ID, cid, "doc.pdf", mediaData, "家谱扫描")
	if status != 200 || env.Code != 0 {
		t.Fatalf("upload media: %d %+v", status, env)
	}
	var media mediaResp
	if err := json.Unmarshal(env.Data, &media); err != nil {
		t.Fatal(err)
	}
	mediaBase := strings.TrimPrefix(media.URL, "/uploads/")

	// Export canvas as ZIP.
	resp, err := ts.client.Get(ts.server.URL + "/api/v1/canvases/" + cid + "/export/zip")
	if err != nil {
		t.Fatal(err)
	}
	zipRaw, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != 200 || !strings.Contains(resp.Header.Get("Content-Type"), "application/zip") {
		t.Fatalf("export zip: status=%d type=%q body=%q", resp.StatusCode, resp.Header.Get("Content-Type"), zipRaw)
	}
	if cd := resp.Header.Get("Content-Disposition"); !strings.Contains(cd, ".zip") {
		t.Fatalf("export zip content-disposition = %q", cd)
	}
	entries := readZip(t, zipRaw)
	if string(entries["uploads/"+avatarName]) != string(avatarData) {
		t.Fatalf("zip missing avatar entry")
	}
	if string(entries["uploads/"+mediaBase]) != string(mediaData) {
		t.Fatalf("zip missing media entry")
	}
	var doc model.ExportDocument
	if err := json.Unmarshal(entries["data.json"], &doc); err != nil {
		t.Fatal(err)
	}
	if doc.Format != model.ExportFormat || len(doc.Canvases) != 1 || len(doc.Canvases[0].Persons) != 1 || len(doc.Canvases[0].Media) != 1 {
		t.Fatalf("unexpected zip data.json: %+v", doc)
	}

	// Export all canvases as ZIP.
	resp, err = ts.client.Get(ts.server.URL + "/api/v1/export/zip")
	if err != nil {
		t.Fatal(err)
	}
	allRaw, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != 200 {
		t.Fatalf("export all zip status = %d", resp.StatusCode)
	}
	allEntries := readZip(t, allRaw)
	var allDoc model.ExportDocument
	if err := json.Unmarshal(allEntries["data.json"], &allDoc); err != nil {
		t.Fatal(err)
	}
	if len(allDoc.Canvases) != 1 || len(allEntries) < 3 {
		t.Fatalf("unexpected all zip: %d entries, %d canvases", len(allEntries), len(allDoc.Canvases))
	}

	// Import ZIP into a new canvas; resources get new filenames.
	status, raw := ts.uploadZip("/api/v1/import/zip", zipRaw)
	if status != 200 {
		t.Fatalf("import zip status = %d body=%s", status, raw)
	}
	var result model.ImportResult
	if err := json.Unmarshal(decodeEnvelope(t, raw).Data, &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Canvases) != 1 || result.Canvases[0].Name != "我的画布（导入）" ||
		result.PersonCount != 1 || result.MediaCount != 1 || result.ResourceCount != 2 || result.MissingResourceCount != 0 {
		t.Fatalf("unexpected import result: %+v", result)
	}
	importedID := result.Canvases[0].ID

	_, _, graphData := ts.doJSON(http.MethodGet, "/api/v1/canvases/"+importedID+"/graph", nil)
	var graph model.Graph
	if err := json.Unmarshal(graphData, &graph); err != nil {
		t.Fatal(err)
	}
	if len(graph.Persons) != 1 || len(graph.Media) != 1 {
		t.Fatalf("unexpected imported graph: %+v", graph)
	}
	newAvatarURL := graph.Persons[0].AvatarURL
	if newAvatarURL == nil || *newAvatarURL == "/uploads/"+avatarName || !strings.HasPrefix(*newAvatarURL, "/uploads/") {
		t.Fatalf("avatar URL not remapped: %v", newAvatarURL)
	}
	newAvatarFile := filepath.Join(ts.upload, strings.TrimPrefix(*newAvatarURL, "/uploads/"))
	if got, err := os.ReadFile(newAvatarFile); err != nil || string(got) != string(avatarData) {
		t.Fatalf("new avatar file mismatch: %v %q", err, got)
	}
	newMediaURL := graph.Media[0].URL
	if newMediaURL == media.URL || !strings.HasPrefix(newMediaURL, "/uploads/") {
		t.Fatalf("media URL not remapped: %q", newMediaURL)
	}
	newMediaFile := filepath.Join(ts.upload, strings.TrimPrefix(newMediaURL, "/uploads/"))
	if got, err := os.ReadFile(newMediaFile); err != nil || string(got) != string(mediaData) {
		t.Fatalf("new media file mismatch: %v %q", err, got)
	}
	// Old files remain intact.
	if _, err := os.Stat(filepath.Join(ts.upload, avatarName)); err != nil {
		t.Fatalf("old avatar removed: %v", err)
	}
	if _, err := os.Stat(filepath.Join(ts.upload, mediaBase)); err != nil {
		t.Fatalf("old media removed: %v", err)
	}
	if graph.Persons[0].X != 12 || graph.Persons[0].Y != 34 {
		t.Fatalf("coordinates not imported: %+v", graph.Persons[0])
	}

	// ZIP import with missing resource keeps original URL and reports missing count.
	missingDoc := model.ExportDocument{
		Format:  model.ExportFormat,
		Version: model.ExportVersion,
		Canvases: []model.CanvasExport{{
			Name:    "缺资源",
			Persons: []model.Person{{ID: "p1", Name: "甲", AvatarURL: strPtr("/uploads/ghost.png")}},
		}},
	}
	missingJSON, _ := json.Marshal(missingDoc)
	missingZip := makeZip(t, map[string][]byte{"data.json": missingJSON})
	status, raw = ts.uploadZip("/api/v1/import/zip", missingZip)
	if status != 200 {
		t.Fatalf("import missing resource zip: %d %s", status, raw)
	}
	var missingResult model.ImportResult
	if err := json.Unmarshal(decodeEnvelope(t, raw).Data, &missingResult); err != nil {
		t.Fatal(err)
	}
	if missingResult.ResourceCount != 0 || missingResult.MissingResourceCount != 1 {
		t.Fatalf("unexpected missing resource result: %+v", missingResult)
	}
	_, _, missGraphData := ts.doJSON(http.MethodGet, "/api/v1/canvases/"+missingResult.Canvases[0].ID+"/graph", nil)
	var missGraph model.Graph
	if err := json.Unmarshal(missGraphData, &missGraph); err != nil {
		t.Fatal(err)
	}
	if missGraph.Persons[0].AvatarURL == nil || *missGraph.Persons[0].AvatarURL != "/uploads/ghost.png" {
		t.Fatalf("missing avatar URL should be preserved: %+v", missGraph.Persons[0])
	}
}

func TestImportZipValidationAndRollback(t *testing.T) {
	ts := newTestServer(t)
	initialCanvases := len(ts.listCanvases())
	initialFiles, err := os.ReadDir(ts.upload)
	if err != nil && !os.IsNotExist(err) {
		t.Fatal(err)
	}
	if len(initialFiles) != 0 {
		t.Fatalf("expected empty upload dir, got %d files", len(initialFiles))
	}

	status, raw := ts.uploadZip("/api/v1/import/zip", []byte("not a zip"))
	if status != 400 || !strings.Contains(decodeEnvelope(t, raw).Message, "压缩包格式错误") {
		t.Fatalf("bad zip: %d %s", status, raw)
	}

	noDataZip := makeZip(t, map[string][]byte{"uploads/a.png": []byte("x")})
	status, raw = ts.uploadZip("/api/v1/import/zip", noDataZip)
	if status != 400 || !strings.Contains(decodeEnvelope(t, raw).Message, "缺少 data.json") {
		t.Fatalf("zip without data.json: %d %s", status, raw)
	}

	// Referenced resource with disallowed extension is rejected.
	badExtDoc := model.ExportDocument{
		Format:  model.ExportFormat,
		Version: model.ExportVersion,
		Canvases: []model.CanvasExport{{
			Name:    "坏扩展名",
			Persons: []model.Person{{ID: "p1", Name: "甲", AvatarURL: strPtr("/uploads/evil.html")}},
		}},
	}
	badExtJSON, _ := json.Marshal(badExtDoc)
	status, raw = ts.uploadZip("/api/v1/import/zip", makeZip(t, map[string][]byte{
		"data.json":         badExtJSON,
		"uploads/evil.html": []byte("<script>alert(1)</script>"),
	}))
	if status != 400 || !strings.Contains(decodeEnvelope(t, raw).Message, "不支持的资源文件类型") {
		t.Fatalf("bad extension zip: %d %s", status, raw)
	}

	// Path traversal entry is rejected.
	status, raw = ts.uploadZip("/api/v1/import/zip", makeZip(t, map[string][]byte{
		"data.json":        badExtJSON,
		"uploads/../x.png": []byte("x"),
	}))
	if status != 400 || !strings.Contains(decodeEnvelope(t, raw).Message, "非法文件路径") {
		t.Fatalf("traversal zip: %d %s", status, raw)
	}

	// Validation failure rolls back imported canvas and copied resource files.
	badDoc := model.ExportDocument{
		Format:  model.ExportFormat,
		Version: model.ExportVersion,
		Canvases: []model.CanvasExport{{
			Name: "应回滚",
			Persons: []model.Person{{
				ID: "p1", Name: "甲", Gender: "invalid", AvatarURL: strPtr("/uploads/pic.png"),
			}},
		}},
	}
	badJSON, _ := json.Marshal(badDoc)
	status, raw = ts.uploadZip("/api/v1/import/zip", makeZip(t, map[string][]byte{
		"data.json":       badJSON,
		"uploads/pic.png": []byte("png-bytes"),
	}))
	if status != 400 || !strings.Contains(decodeEnvelope(t, raw).Message, "性别值不合法") {
		t.Fatalf("invalid person zip: %d %s", status, raw)
	}
	if got := len(ts.listCanvases()); got != initialCanvases {
		t.Fatalf("canvas count changed after failed zip import: %d -> %d", initialCanvases, got)
	}
	files, err := os.ReadDir(ts.upload)
	if err != nil && !os.IsNotExist(err) {
		t.Fatal(err)
	}
	if len(files) != 0 {
		t.Fatalf("failed zip import left files behind: %d", len(files))
	}
}

func TestJSONImportSharedMediaFileNotDeletedWhileReferenced(t *testing.T) {
	ts := newTestServer(t)
	cid := ts.defaultCanvasID()
	p := ts.createPerson(cid, "原人物")
	content := []byte("\x89PNG\r\n\x1a\nshared")
	status, env := ts.uploadMediaFile(p.ID, cid, "pic.png", content, "原图")
	if status != 200 || env.Code != 0 {
		t.Fatalf("upload media: %d %+v", status, env)
	}
	var media mediaResp
	if err := json.Unmarshal(env.Data, &media); err != nil {
		t.Fatal(err)
	}
	mediaFile := filepath.Join(ts.upload, strings.TrimPrefix(media.URL, "/uploads/"))

	// JSON export + import shares the same file URL.
	_, _, exportData := ts.doJSON(http.MethodGet, "/api/v1/canvases/"+cid+"/export", nil)
	var doc model.ExportDocument
	if err := json.Unmarshal(exportData, &doc); err != nil {
		t.Fatal(err)
	}
	status, env = ts.doEnvelope(http.MethodPost, "/api/v1/import", doc)
	if status != 200 || env.Code != 0 {
		t.Fatalf("import json: %d %+v", status, env)
	}
	var result model.ImportResult
	if err := json.Unmarshal(env.Data, &result); err != nil {
		t.Fatal(err)
	}
	importedID := result.Canvases[0].ID
	_, _, graphData := ts.doJSON(http.MethodGet, "/api/v1/canvases/"+importedID+"/graph", nil)
	var graph model.Graph
	if err := json.Unmarshal(graphData, &graph); err != nil {
		t.Fatal(err)
	}
	importedMedia := graph.Media[0]
	if importedMedia.URL != media.URL {
		t.Fatalf("json import should keep shared URL: %q vs %q", importedMedia.URL, media.URL)
	}

	// Deleting the imported copy must not delete the file still referenced by the original canvas.
	status, code, _ := ts.doJSON(http.MethodDelete, "/api/v1/canvases/"+importedID+"/media/"+importedMedia.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete imported media: %d/%d", status, code)
	}
	if _, err := os.Stat(mediaFile); err != nil {
		t.Fatalf("shared media file was deleted while still referenced: %v", err)
	}

	// Deleting the last reference removes the file.
	status, code, _ = ts.doJSON(http.MethodDelete, "/api/v1/canvases/"+cid+"/media/"+media.ID, nil)
	if status != 200 || code != 0 {
		t.Fatalf("delete original media: %d/%d", status, code)
	}
	if _, err := os.Stat(mediaFile); !os.IsNotExist(err) {
		t.Fatalf("unreferenced media file should be removed, stat err=%v", err)
	}
}
