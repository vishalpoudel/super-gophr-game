package main

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
)

// producer abstracts producing a game event to Kafka (eases testing).
type producer interface {
	Produce(ctx context.Context, key string, event gameEvent) error
}

// server wires the HTTP handlers with their dependencies.
type server struct {
	producer producer
	logger   *slog.Logger
}

// gameEvent matches the `game.events` JSON schema from the system contract.
type gameEvent struct {
	EventID   string `json:"event_id"`
	SessionID string `json:"session_id"`
	PlayerID  string `json:"player_id"`
	Username  string `json:"username"`
	Level     int    `json:"level"`
	Type      string `json:"type"`
	Points    int    `json:"points"`
	TS        string `json:"ts"`
}

// eventRequest is the inbound body for POST /game/event.
type eventRequest struct {
	SessionID string `json:"session_id"`
	Level     int    `json:"level"`
	Type      string `json:"type"`
	Points    int    `json:"points"`
}

var validEventTypes = map[string]bool{
	"start": true,
	"coin":  true,
	"enemy": true,
	"goal":  true,
	"death": true,
}

func newServer(p producer, logger *slog.Logger) http.Handler {
	s := &server{producer: p, logger: logger}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /game/session", s.handleCreateSession)
	mux.HandleFunc("POST /game/event", s.handleCreateEvent)
	mux.HandleFunc("GET /game/health", s.handleHealth)
	mux.HandleFunc("GET /health", s.handleHealth)

	return mux
}

func (s *server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// handleCreateSession creates a stateless session: just a new uuid at level 1.
func (s *server) handleCreateSession(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusCreated, map[string]any{
		"session_id": uuid.NewString(),
		"level":      1,
	})
}

// handleCreateEvent validates the request, builds a game.events message, and
// produces it to Kafka keyed by session_id.
func (s *server) handleCreateEvent(w http.ResponseWriter, r *http.Request) {
	playerID := r.Header.Get("X-Player-Id")
	username := r.Header.Get("X-Username")
	if playerID == "" {
		writeError(w, http.StatusUnauthorized, "missing X-Player-Id header")
		return
	}

	var req eventRequest
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	if req.SessionID == "" {
		writeError(w, http.StatusBadRequest, "session_id is required")
		return
	}
	if _, err := uuid.Parse(req.SessionID); err != nil {
		writeError(w, http.StatusBadRequest, "session_id must be a valid uuid")
		return
	}
	if !validEventTypes[req.Type] {
		writeError(w, http.StatusBadRequest, "type must be one of start, coin, enemy, goal, death")
		return
	}
	if req.Level < 1 || req.Level > 3 {
		writeError(w, http.StatusBadRequest, "level must be between 1 and 3")
		return
	}

	event := gameEvent{
		EventID:   uuid.NewString(),
		SessionID: req.SessionID,
		PlayerID:  playerID,
		Username:  username,
		Level:     req.Level,
		Type:      req.Type,
		Points:    req.Points,
		TS:        time.Now().UTC().Format(time.RFC3339),
	}

	if err := s.producer.Produce(r.Context(), req.SessionID, event); err != nil {
		s.logger.Error("failed to produce game event",
			"err", err,
			"session_id", req.SessionID,
			"type", req.Type,
		)
		writeError(w, http.StatusBadGateway, "failed to publish event")
		return
	}

	s.logger.Info("game event produced",
		"event_id", event.EventID,
		"session_id", event.SessionID,
		"player_id", event.PlayerID,
		"type", event.Type,
		"level", event.Level,
	)

	w.WriteHeader(http.StatusAccepted)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
