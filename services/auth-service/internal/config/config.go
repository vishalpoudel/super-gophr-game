package config

import "os"

// Config holds all runtime configuration for the auth-service, sourced from
// environment variables with sane defaults taken from the system contract.
type Config struct {
	Port        string
	DatabaseURL string
	JWTSecret   string
	JWTIssuer   string
}

// Load reads configuration from the environment, applying contract defaults.
func Load() Config {
	return Config{
		Port:        getenv("PORT", "8081"),
		DatabaseURL: getenv("DATABASE_URL", "postgres://postgres:postgres@postgres:5432/authdb?sslmode=disable"),
		JWTSecret:   getenv("JWT_SECRET", "dev-secret-change-me"),
		JWTIssuer:   getenv("JWT_ISSUER", "super-gopher-bros"),
	}
}

func getenv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
