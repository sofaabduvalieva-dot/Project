package main

import "time"

type User struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Role  string `json:"role"`
	Photo string `json:"photo,omitempty"`
	Bio   string `json:"bio,omitempty"`
}

type Bid struct {
	ID      string    `json:"id"`
	Price   int       `json:"price"`
	Message string    `json:"message"`
	From    User      `json:"from"`
	At      time.Time `json:"at"`
}

type Task struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Subject   string    `json:"subject"`
	Budget    int       `json:"budget"`
	Deadline  string    `json:"deadline"`
	Desc      string    `json:"desc"`
	CreatedAt time.Time `json:"createdAt"`
	Status    string    `json:"status"`
	Customer  User      `json:"customer"`
	Executor  *User     `json:"executor,omitempty"`
	Bids      []Bid     `json:"bids"`
}

// Persisted store shape
type Persisted struct {
	Users map[string]User `json:"users"`
	Tasks []Task          `json:"tasks"`
}
