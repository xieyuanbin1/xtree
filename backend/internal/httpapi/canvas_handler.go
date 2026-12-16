package httpapi

import (
	"github.com/gin-gonic/gin"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
)

func (h *handlers) listCanvases(c *gin.Context) {
	canvases, err := h.svc.ListCanvases(c.Request.Context())
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, canvases)
}

func (h *handlers) createCanvas(c *gin.Context) {
	var in model.CanvasInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	cv, err := h.svc.CreateCanvas(c.Request.Context(), in.Name)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, cv)
}

func (h *handlers) renameCanvas(c *gin.Context) {
	var in model.CanvasInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	cv, err := h.svc.RenameCanvas(c.Request.Context(), c.Param("canvasId"), in.Name)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, cv)
}

func (h *handlers) deleteCanvas(c *gin.Context) {
	id := c.Param("canvasId")
	if err := h.svc.DeleteCanvas(c.Request.Context(), id); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"id": id})
}
