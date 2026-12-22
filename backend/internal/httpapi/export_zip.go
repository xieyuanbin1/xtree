package httpapi

import (
	"archive/zip"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
	"xtree/backend/internal/service"
)

const (
	maxZipBodyBytes         = 200 << 20
	maxZipUncompressedBytes = 512 << 20
	maxZipFileBytes         = 20 << 20
	maxZipEntries           = 10000
)

var allowedAssetExts = map[string]bool{
	".jpg":  true,
	".jpeg": true,
	".png":  true,
	".webp": true,
	".gif":  true,
	".pdf":  true,
}

// uploadBaseName 仅接受简单的 /uploads/<文件名> 形式，防止路径穿越。
func uploadBaseName(rawURL string) (string, bool) {
	const prefix = "/uploads/"
	if !strings.HasPrefix(rawURL, prefix) {
		return "", false
	}
	base := strings.TrimPrefix(rawURL, prefix)
	if base == "" || base == "." || base == ".." ||
		strings.ContainsAny(base, "/\\\x00") || strings.Contains(base, "..") {
		return "", false
	}
	return base, true
}

func zipFilename(scope string) string {
	return fmt.Sprintf("xtree-%s-%s.zip", scope, time.Now().UTC().Format("20060102-150405"))
}

func (h *handlers) exportCanvasZip(c *gin.Context) {
	doc, err := h.svc.ExportCanvas(c.Request.Context(), c.Param("canvasId"))
	if err != nil {
		fail(c, err)
		return
	}
	writeExportZip(c, doc, h.uploadDir, zipFilename("canvas"))
}

func (h *handlers) exportAllZip(c *gin.Context) {
	doc, err := h.svc.ExportAll(c.Request.Context())
	if err != nil {
		fail(c, err)
		return
	}
	writeExportZip(c, doc, h.uploadDir, zipFilename("all"))
}

func writeExportZip(c *gin.Context, doc *model.ExportDocument, uploadDir, filename string) {
	c.Header("Content-Type", "application/zip")
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	zw := zip.NewWriter(c.Writer)

	w, err := zw.Create("data.json")
	if err == nil {
		enc := json.NewEncoder(w)
		enc.SetEscapeHTML(false)
		if err := enc.Encode(doc); err != nil {
			log.Printf("write zip data.json: %v", err)
		}
	} else {
		log.Printf("create zip data.json: %v", err)
	}

	seen := map[string]bool{}
	addFile := func(rawURL string) {
		base, ok := uploadBaseName(rawURL)
		if !ok || seen[base] {
			return
		}
		seen[base] = true
		srcPath := filepath.Join(uploadDir, base)
		info, err := os.Stat(srcPath)
		if err != nil || info.IsDir() {
			return
		}
		f, err := os.Open(srcPath)
		if err != nil {
			return
		}
		defer f.Close()
		hdr, err := zip.FileInfoHeader(info)
		if err != nil {
			return
		}
		hdr.Name = "uploads/" + base
		hdr.Method = zip.Deflate
		fw, err := zw.CreateHeader(hdr)
		if err != nil {
			log.Printf("create zip entry %s: %v", base, err)
			return
		}
		if _, err := io.Copy(fw, f); err != nil {
			log.Printf("write zip entry %s: %v", base, err)
		}
	}

	for _, cv := range doc.Canvases {
		for _, p := range cv.Persons {
			if p.AvatarURL != nil {
				addFile(*p.AvatarURL)
			}
		}
		for _, m := range cv.Media {
			addFile(m.URL)
		}
	}

	if err := zw.Close(); err != nil {
		log.Printf("close zip: %v", err)
	}
}

func (h *handlers) importZip(c *gin.Context) {
	ctx := c.Request.Context()
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxZipBodyBytes)
	tmp, err := os.CreateTemp("", "xtree-import-*.zip")
	if err != nil {
		fail(c, err)
		return
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)
	if _, err := io.Copy(tmp, c.Request.Body); err != nil {
		_ = tmp.Close()
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			fail(c, apperr.BadRequest("导入压缩包过大（最大 200MB）"))
			return
		}
		fail(c, apperr.BadRequest("读取导入压缩包失败"))
		return
	}
	if err := tmp.Close(); err != nil {
		fail(c, err)
		return
	}

	zr, err := zip.OpenReader(tmpPath)
	if err != nil {
		fail(c, apperr.BadRequest("压缩包格式错误，请选择有效的 ZIP 文件"))
		return
	}
	defer zr.Close()
	if len(zr.File) > maxZipEntries {
		fail(c, apperr.BadRequest("压缩包内文件数量过多"))
		return
	}

	var dataEntry *zip.File
	entries := map[string]*zip.File{}
	for _, f := range zr.File {
		if f.FileInfo().IsDir() {
			continue
		}
		name := f.Name
		if name == "data.json" {
			if dataEntry != nil {
				fail(c, apperr.BadRequest("压缩包中存在重复的 data.json"))
				return
			}
			dataEntry = f
			continue
		}
		if strings.HasPrefix(name, "uploads/") {
			base := strings.TrimPrefix(name, "uploads/")
			if _, ok := uploadBaseName("/uploads/" + base); !ok {
				fail(c, apperr.BadRequest("压缩包包含非法文件路径：%s", name))
				return
			}
			if _, dup := entries[base]; dup {
				fail(c, apperr.BadRequest("压缩包包含重复文件：%s", name))
				return
			}
			entries[base] = f
		}
	}
	if dataEntry == nil {
		fail(c, apperr.BadRequest("压缩包中缺少 data.json"))
		return
	}
	if dataEntry.UncompressedSize64 > maxImportBodyBytes {
		fail(c, apperr.BadRequest("压缩包中的 data.json 过大（最大 50MB）"))
		return
	}
	rc, err := dataEntry.Open()
	if err != nil {
		fail(c, apperr.BadRequest("无法读取压缩包中的 data.json"))
		return
	}
	raw, readErr := io.ReadAll(io.LimitReader(rc, maxImportBodyBytes+1))
	_ = rc.Close()
	if readErr != nil {
		fail(c, apperr.BadRequest("无法读取压缩包中的 data.json"))
		return
	}
	if int64(len(raw)) > maxImportBodyBytes {
		fail(c, apperr.BadRequest("压缩包中的 data.json 过大（最大 50MB）"))
		return
	}
	var doc model.ExportDocument
	if err := json.Unmarshal(raw, &doc); err != nil {
		fail(c, apperr.BadRequest("压缩包中的 data.json 格式错误"))
		return
	}
	if err := service.ValidateExportDocument(&doc); err != nil {
		fail(c, err)
		return
	}

	referenced := map[string]bool{}
	for _, cv := range doc.Canvases {
		for _, p := range cv.Persons {
			if p.AvatarURL != nil {
				if base, ok := uploadBaseName(*p.AvatarURL); ok {
					referenced["/uploads/"+base] = true
				}
			}
		}
		for _, m := range cv.Media {
			if base, ok := uploadBaseName(m.URL); ok {
				referenced["/uploads/"+base] = true
			}
		}
	}

	if err := os.MkdirAll(h.uploadDir, 0o755); err != nil {
		fail(c, err)
		return
	}
	remap := map[string]string{}
	var written []string
	cleanup := func() {
		for _, p := range written {
			_ = os.Remove(p)
		}
	}
	var totalUncompressed uint64
	for base, f := range entries {
		url := "/uploads/" + base
		if !referenced[url] {
			continue
		}
		ext := strings.ToLower(filepath.Ext(base))
		if !allowedAssetExts[ext] {
			cleanup()
			fail(c, apperr.BadRequest("不支持的资源文件类型：%s", base))
			return
		}
		if f.UncompressedSize64 > maxZipFileBytes {
			cleanup()
			fail(c, apperr.BadRequest("资源文件过大：%s", base))
			return
		}
		rc, err := f.Open()
		if err != nil {
			cleanup()
			fail(c, apperr.BadRequest("无法读取压缩包内文件：%s", base))
			return
		}
		newName := uuid.NewString() + ext
		dstPath := filepath.Join(h.uploadDir, newName)
		dst, err := os.OpenFile(dstPath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
		if err != nil {
			_ = rc.Close()
			cleanup()
			fail(c, err)
			return
		}
		written = append(written, dstPath)
		n, copyErr := io.Copy(dst, io.LimitReader(rc, maxZipFileBytes+1))
		closeErr := dst.Close()
		_ = rc.Close()
		if copyErr != nil || closeErr != nil {
			cleanup()
			fail(c, apperr.BadRequest("写入资源文件失败：%s", base))
			return
		}
		if n > maxZipFileBytes {
			cleanup()
			fail(c, apperr.BadRequest("资源文件过大：%s", base))
			return
		}
		totalUncompressed += uint64(n)
		if totalUncompressed > maxZipUncompressedBytes {
			cleanup()
			fail(c, apperr.BadRequest("压缩包解压后过大"))
			return
		}
		remap[url] = "/uploads/" + newName
	}

	result, err := h.svc.ImportCanvasesWithRemap(ctx, &doc, remap)
	if err != nil {
		cleanup()
		fail(c, err)
		return
	}
	result.ResourceCount = len(remap)
	missing := 0
	for url := range referenced {
		if _, ok := remap[url]; !ok {
			missing++
		}
	}
	result.MissingResourceCount = missing
	ok(c, result)
}
