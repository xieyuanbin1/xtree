package httpapi

import (
	"github.com/gin-gonic/gin"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
)

func (h *handlers) createPerson(c *gin.Context) {
	var in model.PersonInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	p, err := h.svc.CreatePerson(c.Request.Context(), c.Param("canvasId"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, p)
}

func (h *handlers) getPerson(c *gin.Context) {
	p, err := h.svc.GetPerson(c.Request.Context(), c.Param("canvasId"), c.Param("id"))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, p)
}

func (h *handlers) updatePerson(c *gin.Context) {
	var in model.PersonInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	p, err := h.svc.UpdatePerson(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, p)
}

func (h *handlers) updatePosition(c *gin.Context) {
	var in model.PositionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	p, err := h.svc.UpdatePersonPosition(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, p)
}

func (h *handlers) deletePerson(c *gin.Context) {
	id := c.Param("id")
	if err := h.svc.DeletePerson(c.Request.Context(), c.Param("canvasId"), id); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"id": id})
}

func (h *handlers) getGraph(c *gin.Context) {
	g, err := h.svc.GetGraph(c.Request.Context(), c.Param("canvasId"))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, g)
}
