package httpapi

import (
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"

	"xtree/backend/internal/service"
)

type handlers struct {
	svc       *service.Service
	uploadDir string
}

func NewRouter(svc *service.Service, uploadDir, corsOrigin, frontendDir string) *gin.Engine {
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
	api.GET("/export", h.exportAll)
	api.GET("/export/zip", h.exportAllZip)
	api.POST("/import", h.importData)
	api.POST("/import/zip", h.importZip)

	cv := api.Group("/canvases/:canvasId")
	cv.GET("/graph", h.getGraph)
	cv.GET("/export", h.exportCanvas)
	cv.GET("/export/zip", h.exportCanvasZip)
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
	if frontendDir != "" {
		serveFrontend(r, frontendDir)
	}
	return r
}

// serveFrontend 托管前端构建产物，并为 SPA 路由回退到 index.html。
func serveFrontend(r *gin.Engine, dir string) {
	absDir, err := filepath.Abs(dir)
	if err != nil {
		return
	}
	indexFile := filepath.Join(absDir, "index.html")
	r.NoRoute(func(c *gin.Context) {
		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead {
			c.JSON(http.StatusNotFound, envelope{Code: 40404, Message: "接口不存在", Data: nil})
			return
		}
		reqPath := c.Request.URL.Path
		if reqPath == "/api" || strings.HasPrefix(reqPath, "/api/") ||
			reqPath == "/uploads" || strings.HasPrefix(reqPath, "/uploads/") {
			c.JSON(http.StatusNotFound, envelope{Code: 40404, Message: "接口不存在", Data: nil})
			return
		}
		rel := strings.TrimPrefix(path.Clean("/"+reqPath), "/")
		if rel != "" {
			target := filepath.Join(absDir, filepath.FromSlash(rel))
			if info, err := os.Stat(target); err == nil && !info.IsDir() {
				if strings.HasPrefix(reqPath, "/assets/") {
					c.Header("Cache-Control", "public, max-age=31536000, immutable")
				}
				c.File(target)
				return
			}
		}
		c.Header("Cache-Control", "no-cache")
		c.File(indexFile)
	})
}
