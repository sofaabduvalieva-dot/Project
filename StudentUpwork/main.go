package main

import (
	"log"
	"net/http"
	"os"
)

func main() {
	app := NewApp("data.json")
	defer app.Store.Close()

	mux := http.NewServeMux()
	mux.Handle("/static/", http.StripPrefix("/static/", http.FileServer(http.Dir("./static"))))
	mux.HandleFunc("/api/state", app.handleState)
	mux.HandleFunc("/api/profile", app.handleAPIProfile)
	mux.HandleFunc("/api/profile/photo", app.handleProfilePhoto)
	mux.HandleFunc("/api/login", app.handleLogin)
	mux.HandleFunc("/api/logout", app.handleLogout)
	mux.HandleFunc("/api/tasks", app.handleTasks)
	mux.HandleFunc("/api/tasks/", app.handleTaskActions) // for /api/tasks/{id}/...
	mux.HandleFunc("/profile", app.handleProfile)
	mux.HandleFunc("/", app.handleIndex)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("Starting server at http://localhost:%s", port)
	if err := http.ListenAndServe(":"+port, mux); err != nil {
		log.Fatal(err)
	}
}
