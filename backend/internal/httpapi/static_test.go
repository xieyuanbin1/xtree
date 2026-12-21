package httpapi

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"xtree/backend/internal/service"
	"xtree/backend/internal/store"
)

func newStaticTestServer(t *testing.T) (*httptest.Server, string) {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	webDir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(webDir, "assets"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(webDir, "index.html"), []byte("<html>xtree</html>"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(webDir, "assets", "app.js"), []byte("console.log('x')"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(filepath.Dir(webDir), "secret.txt"), []byte("secret"), 0o644); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(NewRouter(service.New(st), t.TempDir(), "http://localhost:5173", webDir))
	t.Cleanup(srv.Close)
	return srv, webDir
}

func TestServeFrontendStaticAndSPAFallback(t *testing.T) {
	srv, _ := newStaticTestServer(t)
	client := srv.Client()

	cases := []struct {
		path string
		want string
	}{
		{"/", "<html>xtree</html>"},
		{"/some/client/route", "<html>xtree</html>"},
		{"/assets/app.js", "console.log('x')"},
	}
	for _, tc := range cases {
		resp, err := client.Get(srv.URL + tc.path)
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(resp.Body)
		resp.Body.Close()
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusOK || string(body) != tc.want {
			t.Fatalf("GET %s = %d %q, want 200 %q", tc.path, resp.StatusCode, body, tc.want)
		}
	}

	resp, err := client.Get(srv.URL + "/assets/app.js")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if cc := resp.Header.Get("Cache-Control"); !strings.Contains(cc, "immutable") {
		t.Fatalf("assets Cache-Control = %q, want immutable", cc)
	}

	resp, err = client.Get(srv.URL + "/api/v1/not-found")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound || !strings.Contains(string(body), `"code":40404`) {
		t.Fatalf("unknown API = %d %q, want 404 JSON envelope", resp.StatusCode, body)
	}
}

func TestServeFrontendRejectsPathTraversal(t *testing.T) {
	srv, _ := newStaticTestServer(t)
	req, err := http.NewRequest(http.MethodGet, srv.URL+"/assets/../../secret.txt", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if strings.Contains(string(body), "secret") {
		t.Fatalf("path traversal leaked file: %q", body)
	}
}
