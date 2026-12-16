package apperr

import "fmt"

type Error struct {
	Status  int
	Code    int
	Message string
}

func (e *Error) Error() string { return e.Message }

func New(status, code int, format string, args ...any) *Error {
	return &Error{Status: status, Code: code, Message: fmt.Sprintf(format, args...)}
}

func BadRequest(format string, args ...any) *Error {
	return New(400, 40001, format, args...)
}

func NotFound(format string, args ...any) *Error {
	return New(404, 40404, format, args...)
}
