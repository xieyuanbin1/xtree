package httpapi

import (
	"github.com/gin-gonic/gin"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
)

func (h *handlers) createEvent(c *gin.Context) {
	var in model.PersonEventInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	e, err := h.svc.CreateEvent(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, e)
}

func (h *handlers) updateEvent(c *gin.Context) {
	var in model.PersonEventInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	e, err := h.svc.UpdateEvent(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, e)
}

func (h *handlers) deleteEvent(c *gin.Context) {
	id := c.Param("id")
	if err := h.svc.DeleteEvent(c.Request.Context(), c.Param("canvasId"), id); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"id": id})
}

func (h *handlers) createSource(c *gin.Context) {
	var in model.PersonSourceInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	src, err := h.svc.CreateSource(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, src)
}

func (h *handlers) updateSource(c *gin.Context) {
	var in model.PersonSourceInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	src, err := h.svc.UpdateSource(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, src)
}

func (h *handlers) deleteSource(c *gin.Context) {
	id := c.Param("id")
	if err := h.svc.DeleteSource(c.Request.Context(), c.Param("canvasId"), id); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"id": id})
}

type mediaTitleInput struct {
	Title string `json:"title"`
}

func (h *handlers) updateMedia(c *gin.Context) {
	var in mediaTitleInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	m, err := h.svc.UpdateMediaTitle(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in.Title)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, m)
}
