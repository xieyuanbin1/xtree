package httpapi

import (
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"

	"xtree/backend/internal/service"
)

type handlers struct {
	svc       *service.Service
	uploadDir string
}

func NewRouter(svc *service.Service, uploadDir, corsOrigin string) *gin.Engine {
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())
	r.Use(cors.New(cors.Config{
		AllowOrigins: []string{corsOrigin},
		AllowMethods: []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders: []string{"Content-Type"},
	}))
	h := &handlers{svc: svc, uploadDir: uploadDir}
	api := r.Group("/api/v1")
	api.GET("/health", func(c *gin.Context) { ok(c, gin.H{"status": "ok"}) })
	api.GET("/graph", h.getGraph)
	api.POST("/persons", h.createPerson)
	api.GET("/persons/:id", h.getPerson)
	api.PUT("/persons/:id", h.updatePerson)
	api.PATCH("/persons/:id/position", h.updatePosition)
	api.DELETE("/persons/:id", h.deletePerson)
	api.POST("/uploads/avatar", h.uploadAvatar)
	api.POST("/relationships", h.createRelationship)
	api.GET("/relationships", h.listRelationships)
	api.PATCH("/relationships/:id", h.updateRelationship)
	api.DELETE("/relationships/:id", h.deleteRelationship)
	r.Static("/uploads", uploadDir)
	return r
}
