package httpapi

import (
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
)

const maxAvatarBytes = 2 << 20
const maxMediaBytes = 10 << 20

func (h *handlers) uploadAvatar(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxAvatarBytes+64<<10)
	file, err := c.FormFile("file")
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			fail(c, apperr.BadRequest("头像大小不能超过 2MB"))
			return
		}
		fail(c, apperr.BadRequest("请选择头像文件"))
		return
	}
	if file.Size > maxAvatarBytes {
		fail(c, apperr.BadRequest("头像大小不能超过 2MB"))
		return
	}
	f, err := file.Open()
	if err != nil {
		fail(c, apperr.BadRequest("无法读取头像文件"))
		return
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, maxAvatarBytes+1))
	if err != nil {
		fail(c, apperr.BadRequest("无法读取头像文件"))
		return
	}
	if len(data) > maxAvatarBytes {
		fail(c, apperr.BadRequest("头像大小不能超过 2MB"))
		return
	}
	sniff := data
	if len(sniff) > 512 {
		sniff = sniff[:512]
	}
	contentType := http.DetectContentType(sniff)
	var ext string
	switch strings.TrimSpace(strings.Split(contentType, ";")[0]) {
	case "image/jpeg":
		ext = ".jpg"
	case "image/png":
		ext = ".png"
	case "image/webp":
		ext = ".webp"
	default:
		fail(c, apperr.BadRequest("仅支持 JPG/PNG/WebP 格式"))
		return
	}
	if err := os.MkdirAll(h.uploadDir, 0o755); err != nil {
		fail(c, err)
		return
	}
	name := uuid.NewString() + ext
	if err := os.WriteFile(filepath.Join(h.uploadDir, name), data, 0o644); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"url": "/uploads/" + name})
}

func (h *handlers) uploadMedia(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxMediaBytes+64<<10)
	file, err := c.FormFile("file")
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			fail(c, apperr.BadRequest("附件大小不能超过 10MB"))
			return
		}
		fail(c, apperr.BadRequest("请选择附件文件"))
		return
	}
	if file.Size > maxMediaBytes {
		fail(c, apperr.BadRequest("附件大小不能超过 10MB"))
		return
	}
	f, err := file.Open()
	if err != nil {
		fail(c, apperr.BadRequest("无法读取附件文件"))
		return
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, maxMediaBytes+1))
	if err != nil {
		fail(c, apperr.BadRequest("无法读取附件文件"))
		return
	}
	if len(data) > maxMediaBytes {
		fail(c, apperr.BadRequest("附件大小不能超过 10MB"))
		return
	}
	sniff := data
	if len(sniff) > 512 {
		sniff = sniff[:512]
	}
	detected := strings.TrimSpace(strings.Split(http.DetectContentType(sniff), ";")[0])
	var ext, mediaType string
	switch detected {
	case "image/jpeg":
		ext, mediaType = ".jpg", "image"
	case "image/png":
		ext, mediaType = ".png", "image"
	case "image/webp":
		ext, mediaType = ".webp", "image"
	case "image/gif":
		ext, mediaType = ".gif", "image"
	case "application/pdf":
		ext, mediaType = ".pdf", "document"
	default:
		fail(c, apperr.BadRequest("仅支持 JPG/PNG/WebP/GIF/PDF 格式"))
		return
	}
	if err := os.MkdirAll(h.uploadDir, 0o755); err != nil {
		fail(c, err)
		return
	}
	name := uuid.NewString() + ext
	if err := os.WriteFile(filepath.Join(h.uploadDir, name), data, 0o644); err != nil {
		fail(c, err)
		return
	}
	originalName := filepath.Base(file.Filename)
	if originalName == "." || originalName == string(filepath.Separator) {
		originalName = ""
	}
	title := strings.TrimSpace(c.PostForm("title"))
	if title == "" {
		title = originalName
	}
	media, err := h.svc.CreateMedia(c.Request.Context(), c.Param("canvasId"), c.Param("id"), model.PersonMediaInput{
		MediaType: mediaType,
		Title:     title,
		URL:       "/uploads/" + name,
		FileName:  originalName,
		MimeType:  detected,
		SizeBytes: int64(len(data)),
	})
	if err != nil {
		_ = os.Remove(filepath.Join(h.uploadDir, name))
		fail(c, err)
		return
	}
	ok(c, media)
}

func (h *handlers) deleteMedia(c *gin.Context) {
	media, err := h.svc.DeleteMedia(c.Request.Context(), c.Param("canvasId"), c.Param("id"))
	if err != nil {
		fail(c, err)
		return
	}
	if strings.HasPrefix(media.URL, "/uploads/") {
		referenced, refErr := h.svc.IsUploadReferenced(c.Request.Context(), media.URL)
		if refErr != nil {
			// 无法确认是否仍被引用时保留文件，避免误删其他画布的头像或附件。
			log.Printf("check upload reference %s: %v", media.URL, refErr)
		} else if !referenced {
			name := filepath.Base(media.URL)
			if name != "." && name != string(filepath.Separator) && name != "" {
				_ = os.Remove(filepath.Join(h.uploadDir, name))
			}
		}
	}
	ok(c, gin.H{"id": media.ID})
}
