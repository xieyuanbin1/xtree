package httpapi

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
)

const maxImportBodyBytes = 50 << 20

func (h *handlers) exportCanvas(c *gin.Context) {
	doc, err := h.svc.ExportCanvas(c.Request.Context(), c.Param("canvasId"))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, doc)
}

func (h *handlers) exportAll(c *gin.Context) {
	doc, err := h.svc.ExportAll(c.Request.Context())
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, doc)
}

func (h *handlers) importData(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxImportBodyBytes)
	var doc model.ExportDocument
	if err := c.ShouldBindJSON(&doc); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			fail(c, apperr.BadRequest("导入文件过大（最大 50MB）"))
			return
		}
		fail(c, apperr.BadRequest("导入文件格式错误，请选择有效的 JSON 导出文件"))
		return
	}
	result, err := h.svc.ImportCanvases(c.Request.Context(), &doc)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, result)
}
