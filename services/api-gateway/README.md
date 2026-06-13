# api-gateway

The single ingress for **Super Gopher Bros**. The frontend talks only to this gateway
at `/api/*`. It reverse-proxies to backend services, strips the `/api` prefix, validates
JWTs on protected routes, injects trusted identity headers, and applies permissive CORS.
Built with Go 1.26 using `net/http`, `net/http/httputil`, and `golang-jwt/v5`.

- Module: `github.com/supergopherbros/api-gateway`
- Port: **8080**

## Routing

The gateway strips the leading `/api` segment before forwarding.

| Public path | Target | Auth |
|---|---|---|
| `/api/auth/*` | `auth-service:8081/auth/*` | public |
| `/api/leaderboard` | `leaderboard-service:8001/leaderboard` | public |
| `/api/game/*` | `game-session-service:8082/game/*` | protected |
| `/api/profile/*` | `profile-service:8000/profile/*` | protected |
| `/api/notifications` | `notification-service:8084/notifications` | protected |
| `/health` | handled locally → `200 ok` | public |

## Authentication

Protected routes require `Authorization: Bearer <jwt>`. Tokens are validated as HS256
against `JWT_SECRET` with issuer `JWT_ISSUER` (golang-jwt v5). On failure the gateway
returns `401 {"error":"..."}`.

On success the gateway **strips any client-supplied** `X-Player-Id` / `X-Username`
headers and re-injects them from the token's `sub` and `username` claims, so downstream
services can trust them (the gateway is the only ingress).

## CORS

Permissive CORS for the frontend: `Access-Control-Allow-Origin: *`, methods
`GET, POST, OPTIONS`, headers `Authorization, Content-Type`. Preflight `OPTIONS`
requests are answered with `204`.

## Configuration (environment)

| Var | Default |
|---|---|
| `PORT` | `8080` |
| `JWT_SECRET` | `dev-secret-change-me` |
| `JWT_ISSUER` | `super-gopher-bros` |
| `AUTH_URL` | `http://auth-service:8081` |
| `GAME_URL` | `http://game-session-service:8082` |
| `PROFILE_URL` | `http://profile-service:8000` |
| `LEADERBOARD_URL` | `http://leaderboard-service:8001` |
| `NOTIFICATION_URL` | `http://notification-service:8084` |

## Run

### Locally

```sh
export AUTH_URL="http://localhost:8081"
go run .
```

### Docker

```sh
docker build -t api-gateway .
docker run --rm -p 8080:8080 \
  -e AUTH_URL="http://host.docker.internal:8081" \
  -e JWT_SECRET="dev-secret-change-me" \
  api-gateway
```

Multi-stage build (`golang:1.26-alpine` -> `distroless/static-debian12:nonroot`),
runs as a non-root user.

## Example

```sh
# public
curl -s localhost:8080/api/auth/login -d '{"email":"mario@example.com","password":"itsame"}'

# protected
curl -s localhost:8080/api/profile/me -H "Authorization: Bearer <token>"
```
