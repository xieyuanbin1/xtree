# syntax=docker/dockerfile:1

# 1. 构建前端静态资源
FROM node:22-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2. 编译后端（纯 Go，无 CGO 依赖）
FROM golang:1.27-alpine AS backend
WORKDIR /src/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/xtree ./cmd/server

# 3. 运行镜像：后端同时托管前端构建产物
FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=backend /out/xtree /usr/local/bin/xtree
COPY --from=frontend /src/frontend/dist /app/web
RUN mkdir -p /data /uploads
ENV PORT=8080 \
    DB_PATH=/data/xtree.db \
    UPLOAD_DIR=/uploads \
    FRONTEND_DIR=/app/web \
    TZ=Asia/Shanghai
EXPOSE 8080
VOLUME ["/data", "/uploads"]
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/v1/health" || exit 1
CMD ["xtree"]
