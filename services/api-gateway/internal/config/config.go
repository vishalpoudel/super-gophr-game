package config

import "os"

// Config holds gateway runtime configuration sourced from the environment with
// defaults taken from the system contract.
type Config struct {
	Port      string
	JWTSecret string
	JWTIssuer string

	AuthURL         string
	GameURL         string
	ProfileURL      string
	LeaderboardURL  string
	NotificationURL string
}

// Load reads configuration from the environment, applying contract defaults.
func Load() Config {
	return Config{
		Port:      getenv("PORT", "8080"),
		JWTSecret: getenv("JWT_SECRET", "dev-secret-change-me"),
		JWTIssuer: getenv("JWT_ISSUER", "super-gopher-bros"),

		AuthURL:         getenv("AUTH_URL", "http://auth-service:8081"),
		GameURL:         getenv("GAME_URL", "http://game-session-service:8082"),
		ProfileURL:      getenv("PROFILE_URL", "http://profile-service:8000"),
		LeaderboardURL:  getenv("LEADERBOARD_URL", "http://leaderboard-service:8001"),
		NotificationURL: getenv("NOTIFICATION_URL", "http://notification-service:8084"),
	}
}

func getenv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
