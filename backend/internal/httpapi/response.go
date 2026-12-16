package httpapi

import (
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"

	"xtree/backend/internal/apperr"
)

type envelope struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data"`
}

func ok(c *gin.Context, data any) {
	c.JSON(http.StatusOK, envelope{Code: 0, Message: "ok", Data: data})
}

func fail(c *gin.Context, err error) {
	var ae *apperr.Error
	if errors.As(err, &ae) {
		c.JSON(ae.Status, envelope{Code: ae.Code, Message: ae.Message, Data: nil})
		return
	}
	log.Printf("internal server error: %v", err)
	c.JSON(http.StatusInternalServerError, envelope{Code: 50000, Message: "服务器内部错误", Data: nil})
}
