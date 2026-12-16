package httpapi

import (
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"xtree/backend/internal/apperr"
)

const maxAvatarBytes = 2 << 20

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
