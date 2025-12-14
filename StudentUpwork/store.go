package main

import (
	"encoding/json"
	"os"
	"sync"
	"time"
)

type Store struct {
	path string
	mu   sync.Mutex
	data Persisted
	file *os.File
}

func NewStore(path string) (*Store, error) {
	s := &Store{path: path}
	if err := s.load(); err != nil {
		return nil, err
	}
	return s, nil
}

func (s *Store) load() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	f, err := os.OpenFile(s.path, os.O_RDWR|os.O_CREATE, 0644)
	if err != nil {
		return err
	}
	s.file = f
	stat, _ := f.Stat()
	if stat.Size() == 0 {
		// seed demo data
		demoUser := User{ID: "demo_user", Name: "Алия", Role: "", Photo: "", Bio: "Студентка, готова решать задачи"}
		now := time.Now()
		p := Persisted{Users: map[string]User{"demo_user": demoUser}, Tasks: []Task{
			{ID: "t1", Title: "Решить 5 задач по интегралам", Subject: "Математика", Budget: 400, Deadline: now.Add(3 * 24 * time.Hour).Format("2006-01-02"), Desc: "Нужны подробные решения и проверка ответов. Формат: PDF.", CreatedAt: now, Status: "open", Customer: demoUser, Bids: []Bid{}},
			{ID: "t2", Title: "Исправить баг в C++ проекте", Subject: "Программирование", Budget: 1200, Deadline: now.Add(2 * 24 * time.Hour).Format("2006-01-02"), Desc: "Крэш при работе с потоками. Нужно починить и объяснить причину.", CreatedAt: now, Status: "open", Customer: demoUser, Bids: []Bid{}},
			{ID: "t3", Title: "Перевести эссе на английский (2 стр.)", Subject: "Английский", Budget: 300, Deadline: now.Add(1 * 24 * time.Hour).Format("2006-01-02"), Desc: "Нужен аккуратный перевод и правки грамматики.", CreatedAt: now, Status: "open", Customer: demoUser, Bids: []Bid{}},
		}}
		s.data = p
		return s.persist()
	}
	// read existing
	dec := json.NewDecoder(f)
	var p Persisted
	if err := dec.Decode(&p); err != nil {
		// if file has garbage, re-seed
		p = Persisted{Users: map[string]User{}, Tasks: []Task{}}
	}
	s.data = p
	return nil
}

func (s *Store) persist() error {
	// write to temp file and rename; on Windows rename may fail due to locks,
	// fall back to direct overwrite to be more robust in dev environments.
	tmp := s.path + ".tmp"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0644)
	if err != nil {
		return err
	}
	enc := json.NewEncoder(f)
	enc.SetIndent("", "  ")
	if err := enc.Encode(&s.data); err != nil {
		f.Close()
		return err
	}
	f.Close()
	if err := os.Rename(tmp, s.path); err != nil {
		// fallback: write directly to target file
		b, err2 := json.MarshalIndent(&s.data, "", "  ")
		if err2 != nil {
			return err // original error
		}
		if err2 := os.WriteFile(s.path, b, 0644); err2 != nil {
			return err
		}
		// attempt to remove tmp if exists
		_ = os.Remove(tmp)
		return nil
	}
	return nil
}

func (s *Store) Close() {
	if s.file != nil {
		s.file.Close()
	}
}

// helper methods on store
func (s *Store) AddUser(u User) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.data.Users == nil {
		s.data.Users = map[string]User{}
	}
	s.data.Users[u.ID] = u
	_ = s.persist()
}

func (s *Store) GetUser(id string) (User, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.data.Users[id]
	return u, ok
}

func (s *Store) AddTask(t Task) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.data.Tasks = append([]Task{t}, s.data.Tasks...)
	_ = s.persist()
}

func (s *Store) UpdateTask(t Task) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.data.Tasks {
		if s.data.Tasks[i].ID == t.ID {
			s.data.Tasks[i] = t
			_ = s.persist()
			return
		}
	}
}

func (s *Store) GetTasks() []Task {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Task, len(s.data.Tasks))
	copy(out, s.data.Tasks)
	return out
}

func (s *Store) FindTask(id string) (Task, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, t := range s.data.Tasks {
		if t.ID == id {
			return t, true
		}
	}
	return Task{}, false
}

func (s *Store) SaveTask(t Task) {
	s.UpdateTask(t)
}
