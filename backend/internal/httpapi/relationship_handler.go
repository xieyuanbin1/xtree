package httpapi

import (
	"github.com/gin-gonic/gin"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/model"
)

func (h *handlers) createRelationship(c *gin.Context) {
	var in model.RelationshipInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	r, err := h.svc.CreateRelationship(c.Request.Context(), c.Param("canvasId"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, r)
}

func (h *handlers) updateRelationship(c *gin.Context) {
	var in model.RelationshipUpdateInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, apperr.BadRequest("请求参数格式错误"))
		return
	}
	r, err := h.svc.UpdateRelationship(c.Request.Context(), c.Param("canvasId"), c.Param("id"), in)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, r)
}

func (h *handlers) deleteRelationship(c *gin.Context) {
	id := c.Param("id")
	if err := h.svc.DeleteRelationship(c.Request.Context(), c.Param("canvasId"), id); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"id": id})
}

func (h *handlers) listRelationships(c *gin.Context) {
	rels, err := h.svc.ListRelationships(c.Request.Context(), c.Param("canvasId"))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, rels)
}
