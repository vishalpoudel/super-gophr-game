package store

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrNotFound is returned when a requested user does not exist.
var ErrNotFound = errors.New("user not found")

// ErrConflict is returned when an email or username already exists.
var ErrConflict = errors.New("email or username already exists")

// User represents a row in the users table.
type User struct {
	ID           uuid.UUID
	Email        string
	Username     string
	PasswordHash string
	CreatedAt    time.Time
}

// Store wraps a pgx connection pool for user persistence.
type Store struct {
	pool *pgxpool.Pool
}

// New creates a Store, connecting to the database referenced by databaseURL.
func New(ctx context.Context, databaseURL string) (*Store, error) {
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, fmt.Errorf("create pgx pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping database: %w", err)
	}
	return &Store{pool: pool}, nil
}

// Close releases the underlying connection pool.
func (s *Store) Close() { s.pool.Close() }

// Migrate creates the pgcrypto extension and the users table if absent.
func (s *Store) Migrate(ctx context.Context) error {
	const ddl = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text UNIQUE NOT NULL,
    username      text UNIQUE NOT NULL,
    password_hash text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);`
	if _, err := s.pool.Exec(ctx, ddl); err != nil {
		return fmt.Errorf("run migration: %w", err)
	}
	return nil
}

// CreateUser inserts a new user. It returns ErrConflict on a unique violation.
func (s *Store) CreateUser(ctx context.Context, email, username, passwordHash string) (User, error) {
	const q = `
INSERT INTO users (email, username, password_hash)
VALUES ($1, $2, $3)
RETURNING id, email, username, password_hash, created_at;`
	var u User
	err := s.pool.QueryRow(ctx, q, email, username, passwordHash).
		Scan(&u.ID, &u.Email, &u.Username, &u.PasswordHash, &u.CreatedAt)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return User{}, ErrConflict
		}
		return User{}, fmt.Errorf("insert user: %w", err)
	}
	return u, nil
}

// GetByEmail looks up a user by email. Returns ErrNotFound if absent.
func (s *Store) GetByEmail(ctx context.Context, email string) (User, error) {
	const q = `SELECT id, email, username, password_hash, created_at FROM users WHERE email = $1;`
	return s.scanOne(ctx, q, email)
}

// GetByID looks up a user by id. Returns ErrNotFound if absent.
func (s *Store) GetByID(ctx context.Context, id uuid.UUID) (User, error) {
	const q = `SELECT id, email, username, password_hash, created_at FROM users WHERE id = $1;`
	return s.scanOne(ctx, q, id)
}

func (s *Store) scanOne(ctx context.Context, q string, arg any) (User, error) {
	var u User
	err := s.pool.QueryRow(ctx, q, arg).
		Scan(&u.ID, &u.Email, &u.Username, &u.PasswordHash, &u.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return User{}, ErrNotFound
		}
		return User{}, fmt.Errorf("query user: %w", err)
	}
	return u, nil
}
