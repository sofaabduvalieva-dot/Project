package main

import (
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type App struct {
	Store *Store
	tpl   string
}

func NewApp(dataPath string) *App {
	st, err := NewStore(dataPath)
	if err != nil {
		log.Fatal(err)
	}
	return &App{Store: st, tpl: "templates/index.html"}
}

func (a *App) handleIndex(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" && !strings.HasPrefix(r.URL.Path, "/static/") {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, a.tpl)
}

// helpers
func readJSON(r *http.Request, v interface{}) error {
	d, err := io.ReadAll(r.Body)
	if err != nil {
		return err
	}
	return json.Unmarshal(d, v)
}

// session via cookie "sid"
func (a *App) getUserFromCookie(r *http.Request) (*User, bool) {
	c, err := r.Cookie("sid")
	if err != nil {
		return nil, false
	}
	id := c.Value
	u, ok := a.Store.GetUser(id)
	if !ok {
		return nil, false
	}
	return &u, true
}

func (a *App) handleState(w http.ResponseWriter, r *http.Request) {
	u, _ := a.getUserFromCookie(r)
	tasks := a.Store.GetTasks()
	res := map[string]interface{}{"user": u, "tasks": tasks}
	writeJSON(w, res)
}

// profile API for current user
func (a *App) handleAPIProfile(w http.ResponseWriter, r *http.Request) {
	u, ok := a.getUserFromCookie(r)
	if !ok || u == nil {
		http.Error(w, "login required", http.StatusUnauthorized)
		return
	}
	// update profile: PUT {name, bio}
	if r.Method == "PUT" {
		var in struct {
			Name string `json:"name"`
			Bio  string `json:"bio"`
		}
		if err := readJSON(r, &in); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		u.Name = in.Name
		u.Bio = in.Bio
		a.Store.AddUser(*u)
		writeJSON(w, map[string]interface{}{"user": u})
		return
	}
	tasks := a.Store.GetTasks()
	var myCreated []Task
	var myAssigned []Task
	var myBids []Bid
	for _, t := range tasks {
		if t.Customer.ID == u.ID {
			myCreated = append(myCreated, t)
		}
		if t.Executor != nil && t.Executor.ID == u.ID {
			myAssigned = append(myAssigned, t)
		}
		for _, b := range t.Bids {
			if b.From.ID == u.ID {
				myBids = append(myBids, b)
			}
		}
	}
	res := map[string]interface{}{"user": u, "created": myCreated, "assigned": myAssigned, "bids": myBids}
	writeJSON(w, res)
}

// Serve profile page
func (a *App) handleProfile(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" {
		http.Error(w, "method", http.StatusMethodNotAllowed)
		return
	}
	http.ServeFile(w, r, "templates/profile.html")
}

// handle profile photo upload
func (a *App) handleProfilePhoto(w http.ResponseWriter, r *http.Request) {
	u, ok := a.getUserFromCookie(r)
	if !ok {
		http.Error(w, "login required", http.StatusUnauthorized)
		return
	}
	if r.Method != "POST" {
		http.Error(w, "method", http.StatusMethodNotAllowed)
		return
	}
	// parse multipart form (limit size to 5MB)
	if err := r.ParseMultipartForm(5 << 20); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	file, hdr, err := r.FormFile("photo")
	if err != nil {
		http.Error(w, "photo required", http.StatusBadRequest)
		return
	}
	defer file.Close()
	// ensure uploads dir
	uploads := filepath.Join("static", "uploads")
	_ = os.MkdirAll(uploads, 0755)
	// safe filename
	ext := filepath.Ext(hdr.Filename)
	fname := u.ID + "_" + RandID() + ext
	dst := filepath.Join(uploads, fname)
	out, err := os.Create(dst)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer out.Close()
	if _, err := io.Copy(out, file); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	// update user photo URL
	u.Photo = "/static/uploads/" + fname
	a.Store.AddUser(*u)
	writeJSON(w, map[string]interface{}{"user": u})
}

func writeJSON(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}

func (a *App) handleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "method", http.StatusMethodNotAllowed)
		return
	}
	var body struct{ Name string }
	if err := readJSON(r, &body); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	id := "u_" + RandID()
	user := User{ID: id, Name: body.Name, Role: ""}
	a.Store.AddUser(user)
	http.SetCookie(w, &http.Cookie{Name: "sid", Value: user.ID, Path: "/", HttpOnly: true})
	writeJSON(w, map[string]interface{}{"user": user})
}

func (a *App) handleLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		http.Error(w, "method", http.StatusMethodNotAllowed)
		return
	}
	http.SetCookie(w, &http.Cookie{Name: "sid", Value: "", Path: "/", MaxAge: -1})
	writeJSON(w, map[string]interface{}{"ok": true})
}

func (a *App) handleTasks(w http.ResponseWriter, r *http.Request) {
	user, _ := a.getUserFromCookie(r)
	if r.Method == "GET" {
		// list with simple query params
		tasks := a.Store.GetTasks()
		writeJSON(w, tasks)
		return
	}
	if r.Method == "POST" {
		if user == nil {
			http.Error(w, "login required", http.StatusForbidden)
			return
		}
		var in struct {
			Title    string `json:"title"`
			Subject  string `json:"subject"`
			Budget   int    `json:"budget"`
			Deadline string `json:"deadline"`
			Desc     string `json:"desc"`
		}
		if err := readJSON(r, &in); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		t := Task{ID: "t_" + RandID(), Title: in.Title, Subject: in.Subject, Budget: in.Budget, Deadline: in.Deadline, Desc: in.Desc, CreatedAt: time.Now(), Status: "open", Customer: *user, Bids: []Bid{}}
		a.Store.AddTask(t)
		writeJSON(w, t)
		return
	}
	http.Error(w, "method", http.StatusMethodNotAllowed)
}

func (a *App) handleTaskActions(w http.ResponseWriter, r *http.Request) {
	// path: /api/tasks/{id}/action
	p := strings.TrimPrefix(r.URL.Path, "/api/tasks/")
	parts := strings.Split(strings.Trim(p, "/"), "/")
	if len(parts) == 0 || parts[0] == "" {
		http.NotFound(w, r)
		return
	}
	id := parts[0]
	action := ""
	if len(parts) > 1 {
		action = parts[1]
	}

	user, _ := a.getUserFromCookie(r)
	if action == "bid" && r.Method == "POST" {
		if user == nil {
			http.Error(w, "login required", http.StatusForbidden)
			return
		}
		var in struct {
			Price   int    `json:"price"`
			Message string `json:"message"`
		}
		if err := readJSON(r, &in); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		t, ok := a.Store.FindTask(id)
		if !ok {
			http.NotFound(w, r)
			return
		}
		b := Bid{ID: "b_" + RandID(), Price: in.Price, Message: in.Message, From: *user, At: time.Now()}
		t.Bids = append(t.Bids, b)
		a.Store.SaveTask(t)
		writeJSON(w, b)
		return
	}

	if action == "assign" && r.Method == "POST" {
		if user == nil {
			http.Error(w, "login required", http.StatusForbidden)
			return
		}
		var in struct {
			BidID string `json:"bidId"`
		}
		if err := readJSON(r, &in); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		t, ok := a.Store.FindTask(id)
		if !ok {
			http.NotFound(w, r)
			return
		}
		if t.Customer.ID != user.ID {
			http.Error(w, "only customer can assign", http.StatusForbidden)
			return
		}
		var chosen *User
		for _, b := range t.Bids {
			if b.ID == in.BidID {
				chosen = &b.From
				break
			}
		}
		if chosen == nil {
			http.Error(w, "bid not found", http.StatusBadRequest)
			return
		}
		t.Executor = chosen
		t.Status = "assigned"
		a.Store.SaveTask(t)
		writeJSON(w, t)
		return
	}

	if action == "complete" && r.Method == "POST" {
		if user == nil {
			http.Error(w, "login required", http.StatusForbidden)
			return
		}
		t, ok := a.Store.FindTask(id)
		if !ok {
			http.NotFound(w, r)
			return
		}
		if t.Executor == nil || t.Executor.ID != user.ID {
			http.Error(w, "only assigned executor can complete", http.StatusForbidden)
			return
		}
		t.Status = "completed"
		a.Store.SaveTask(t)
		writeJSON(w, t)
		return
	}

	if action == "" && r.Method == "GET" {
		// get task
		t, ok := a.Store.FindTask(id)
		if !ok {
			http.NotFound(w, r)
			return
		}
		writeJSON(w, t)
		return
	}

	http.Error(w, "not found", http.StatusNotFound)
}
