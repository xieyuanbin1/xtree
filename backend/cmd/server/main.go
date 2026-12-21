package main

import (
	"log"

	"xtree/backend/internal/config"
	"xtree/backend/internal/httpapi"
	"xtree/backend/internal/service"
	"xtree/backend/internal/store"
)

func main() {
	cfg := config.Load()
	st, err := store.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("open db: %v", err)
	}
	defer st.Close()
	svc := service.New(st)
	r := httpapi.NewRouter(svc, cfg.UploadDir, cfg.CORSOrigin, cfg.FrontendDir)
	log.Printf("listening on :%s", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatal(err)
	}
}
