# auth-service

Authentication service for **Super Gopher Bros**. Issues and validates HS256 JWTs,
stores users in Postgres (`authdb`), and exposes a small REST API. Built with Go 1.26,
the standard `net/http` ServeMux (Go 1.22+ pattern routing), `pgx/v5`, `golang-jwt/v5`,
and `bcrypt`.

- Module: `github.com/supergopherbros/auth-service`
- Port: **8081**

## Endpoints

| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| `POST` | `/auth/register` | public | `{email,username,password}` | `201 {token,user:{id,email,username}}` |
| `POST` | `/auth/login` | public | `{email,password}` | `200 {token,user}` |
| `GET` | `/auth/me` | `Bearer <jwt>` | — | `200 {user}` |
| `GET` | `/health` | public | — | `200 ok` |

Errors are JSON `{"error":"..."}` with status `400` (validation / bad JSON),
`401` (bad credentials / token), `409` (duplicate email or username).

### JWT

HS256 signed with `JWT_SECRET`. Claims: `sub` = user id (uuid), `username`, `email`,
`iss` = `JWT_ISSUER`, `iat`, and `exp` (24h).

## Configuration (environment)

| Var | Default | Notes |
|---|---|---|
| `PORT` | `8081` | listen port |
| `DATABASE_URL` | `postgres://postgres:postgres@postgres:5432/authdb?sslmode=disable` | Postgres DSN |
| `JWT_SECRET` | `dev-secret-change-me` | HS256 signing secret |
| `JWT_ISSUER` | `super-gopher-bros` | token issuer |

## Database

On startup the service runs an idempotent migration that ensures the `pgcrypto`
extension exists and creates:

```sql
users(id uuid pk default gen_random_uuid(), email text unique not null,
      username text unique not null, password_hash text not null,
      created_at timestamptz default now())
```

## Run

### Locally

```sh
export DATABASE_URL="postgres://postgres:postgres@localhost:5432/authdb?sslmode=disable"
go run .
```

### Docker

```sh
docker build -t auth-service .
docker run --rm -p 8081:8081 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/authdb?sslmode=disable" \
  -e JWT_SECRET="dev-secret-change-me" \
  auth-service
```

The image is a multi-stage build (`golang:1.26-alpine` -> `distroless/static-debian12:nonroot`)
running as a non-root user.

## Example

```sh
curl -s localhost:8081/auth/register \
  -d '{"email":"mario@example.com","username":"mario","password":"itsame"}'

curl -s localhost:8081/auth/login \
  -d '{"email":"mario@example.com","password":"itsame"}'

curl -s localhost:8081/auth/me -H "Authorization: Bearer <token>"
```
