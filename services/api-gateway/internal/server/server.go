package server

import (
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"

	"github.com/supergopherbros/api-gateway/internal/config"
	"github.com/supergopherbros/api-gateway/internal/token"
)

// Server is the API gateway: a reverse proxy with JWT auth and CORS.
type Server struct {
	cfg      config.Config
	verifier *token.Verifier
	log      *slog.Logger

	proxies map[string]*httputil.ReverseProxy
}

// New constructs the gateway server, building one reverse proxy per backend.
func New(cfg config.Config, v *token.Verifier, log *slog.Logger) (*Server, error) {
	s := &Server{cfg: cfg, verifier: v, log: log, proxies: map[string]*httputil.ReverseProxy{}}
	targets := map[string]string{
		"auth":         cfg.AuthURL,
		"game":         cfg.GameURL,
		"profile":      cfg.ProfileURL,
		"leaderboard":  cfg.LeaderboardURL,
		"notification": cfg.NotificationURL,
	}
	for name, raw := range targets {
		u, err := url.Parse(raw)
		if err != nil {
			return nil, fmt.Errorf("parse %s target %q: %w", name, raw, err)
		}
		p := httputil.NewSingleHostReverseProxy(u)
		p.ErrorHandler = s.proxyErrorHandler(name)
		s.proxies[name] = p
	}
	return s, nil
}

// Routes wires routing using Go 1.22+ pattern matching, then applies CORS and
// request logging across the whole gateway.
func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.handleHealth)

	// Public routes.
	mux.Handle("/api/auth/", s.public("auth"))
	mux.Handle("/api/leaderboard", s.public("leaderboard"))

	// Protected routes (require a valid Bearer token).
	mux.Handle("/api/game/", s.protected("game"))
	mux.Handle("/api/profile/", s.protected("profile"))
	mux.Handle("/api/notifications", s.protected("notification"))

	return s.logging(s.cors(mux))
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("ok"))
}

// public proxies a request after stripping the /api prefix, with no auth.
func (s *Server) public(backend string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.proxy(backend, w, r)
	})
}

// protected validates the Bearer token, injects identity headers, then proxies.
func (s *Server) protected(backend string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw := bearer(r)
		if raw == "" {
			writeError(w, http.StatusUnauthorized, "missing bearer token")
			return
		}
		claims, err := s.verifier.Parse(raw)
		if err != nil {
			s.log.Warn("token rejected", "path", r.URL.Path, "err", err)
			writeError(w, http.StatusUnauthorized, "invalid or expired token")
			return
		}

		// Inject trusted identity headers; strip any client-supplied spoofs first.
		r.Header.Del("X-Player-Id")
		r.Header.Del("X-Username")
		r.Header.Set("X-Player-Id", claims.Subject)
		r.Header.Set("X-Username", claims.Username)

		s.proxy(backend, w, r)
	})
}

// proxy strips the leading /api prefix and forwards to the named backend.
func (s *Server) proxy(backend string, w http.ResponseWriter, r *http.Request) {
	p, ok := s.proxies[backend]
	if !ok {
		writeError(w, http.StatusBadGateway, "unknown backend")
		return
	}
	r.URL.Path = stripAPIPrefix(r.URL.Path)
	if r.URL.RawPath != "" {
		r.URL.RawPath = stripAPIPrefix(r.URL.RawPath)
	}
	p.ServeHTTP(w, r)
}

// stripAPIPrefix removes a single leading "/api" segment.
//   /api/auth/login   -> /auth/login
//   /api/leaderboard  -> /leaderboard
func stripAPIPrefix(p string) string {
	if p == "/api" {
		return "/"
	}
	if strings.HasPrefix(p, "/api/") {
		return strings.TrimPrefix(p, "/api")
	}
	return p
}

func (s *Server) proxyErrorHandler(backend string) func(http.ResponseWriter, *http.Request, error) {
	return func(w http.ResponseWriter, r *http.Request, err error) {
		s.log.Error("upstream error", "backend", backend, "path", r.URL.Path, "err", err)
		writeError(w, http.StatusBadGateway, "upstream service unavailable")
	}
}

// ---- middleware ----

func (s *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Access-Control-Allow-Origin", "*")
		h.Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		h.Set("Access-Control-Max-Age", "86400")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path // capture before any downstream rewrite
		rw := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rw, r)
		s.log.Info("request",
			"method", r.Method,
			"path", path,
			"status", rw.status,
			"remote", r.RemoteAddr,
		)
	})
}

// ---- helpers ----

func bearer(r *http.Request) string {
	h := r.Header.Get("Authorization")
	const prefix = "Bearer "
	if len(h) > len(prefix) && strings.EqualFold(h[:len(prefix)], prefix) {
		return strings.TrimSpace(h[len(prefix):])
	}
	return ""
}

func writeError(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}
