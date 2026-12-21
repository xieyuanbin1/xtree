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
	api.GET("/canvases", h.listCanvases)
	api.POST("/canvases", h.createCanvas)
	api.PATCH("/canvases/:canvasId", h.renameCanvas)
	api.DELETE("/canvases/:canvasId", h.deleteCanvas)
	api.POST("/uploads/avatar", h.uploadAvatar)

	cv := api.Group("/canvases/:canvasId")
	cv.GET("/graph", h.getGraph)
	cv.POST("/persons", h.createPerson)
	cv.GET("/persons/:id", h.getPerson)
	cv.PUT("/persons/:id", h.updatePerson)
	cv.PATCH("/persons/:id/position", h.updatePosition)
	cv.DELETE("/persons/:id", h.deletePerson)
	cv.POST("/persons/:id/events", h.createEvent)
	cv.POST("/persons/:id/sources", h.createSource)
	cv.POST("/persons/:id/media", h.uploadMedia)
	cv.PATCH("/events/:id", h.updateEvent)
	cv.DELETE("/events/:id", h.deleteEvent)
	cv.PATCH("/sources/:id", h.updateSource)
	cv.DELETE("/sources/:id", h.deleteSource)
	cv.PATCH("/media/:id", h.updateMedia)
	cv.DELETE("/media/:id", h.deleteMedia)
	cv.POST("/relationships", h.createRelationship)
	cv.GET("/relationships", h.listRelationships)
	cv.PATCH("/relationships/:id", h.updateRelationship)
	cv.DELETE("/relationships/:id", h.deleteRelationship)
	r.Static("/uploads", uploadDir)
	return r
}
