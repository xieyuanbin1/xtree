package config

import "os"

type Config struct {
	Port        string
	DBPath      string
	UploadDir   string
	CORSOrigin  string
	FrontendDir string
}

func Load() Config {
	get := func(k, def string) string {
		if v := os.Getenv(k); v != "" {
			return v
		}
		return def
	}
	return Config{
		Port:        get("PORT", "8080"),
		DBPath:      get("DB_PATH", "data/xtree.db"),
		UploadDir:   get("UPLOAD_DIR", "uploads"),
		CORSOrigin:  get("CORS_ORIGIN", "http://localhost:5173"),
		FrontendDir: get("FRONTEND_DIR", ""),
	}
}
