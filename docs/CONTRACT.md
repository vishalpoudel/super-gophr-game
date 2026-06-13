# Super Gopher Bros — System Contract (Source of Truth)

This file is the authoritative integration contract for every microservice and the
frontend. **Do not deviate from ports, env vars, topic names, event schemas, or REST
shapes defined here.** If a change is needed, change it here first.

## Project

- Name: **Super Gopher Bros** — a 3D Mario-style platformer with 3 levels.
- Repo root: `game2/`
- Architecture: polyglot microservices, event-driven via Kafka, deployable to AWS EKS.

## Language / runtime versions (use latest stable)

| Component | Language | Version |
|---|---|---|
| api-gateway, auth-service, game-session-service | Go | 1.26 |
| leaderboard-service, profile-service | Python | 3.14 |
| scoring-service | Rust | stable (edition 2024) |
| notification-service | Node / TypeScript | Node 24 / TS 5.x |
| frontend | React 19 + Vite + Three.js (`@react-three/fiber`, `@react-three/drei`) | latest |

## Container ports

| Service | Port |
|---|---|
| api-gateway | 8080 |
| auth-service | 8081 |
| game-session-service | 8082 |
| scoring-service (health/metrics) | 8083 |
| notification-service | 8084 |
| profile-service | 8000 |
| leaderboard-service | 8001 |
| frontend (nginx) | 80 |
| postgres | 5432 |
| kafka | 9092 |

## Environment variables

| Var | Default (dev) | Used by |
|---|---|---|
| `JWT_SECRET` | `dev-secret-change-me` | auth-service, api-gateway |
| `JWT_ISSUER` | `super-gopher-bros` | auth-service, api-gateway |
| `DATABASE_URL` | per-service (see below) | auth, profile, leaderboard, notification |
| `KAFKA_BROKERS` | `kafka:9092` | game-session, scoring, leaderboard, profile, notification |

### Postgres

- User/pass: `postgres` / `postgres`, host `postgres:5432`.
- Databases (created by `infra/postgres/init.sql`): `authdb`, `profiledb`, `leaderboarddb`, `notificationdb`.
- Example `DATABASE_URL`: `postgres://postgres:postgres@postgres:5432/authdb?sslmode=disable`

## Kafka topics (auto-create enabled in dev)

- `game.events` — produced by game-session-service; consumed by scoring-service.
- `score.events` — produced by scoring-service; consumed by leaderboard-service & profile-service.
- `achievement.events` — produced by scoring-service; consumed by notification-service.

### Event JSON schemas

`game.events`
```json
{ "event_id": "uuid", "session_id": "uuid", "player_id": "uuid", "username": "str",
  "level": 1, "type": "start|coin|enemy|goal|death", "points": 0, "ts": "rfc3339" }
```

`score.events`
```json
{ "player_id": "uuid", "username": "str", "session_id": "uuid", "level": 1,
  "score": 0, "completed": false, "ts": "rfc3339" }
```

`achievement.events`
```json
{ "player_id": "uuid", "username": "str", "code": "str", "title": "str", "ts": "rfc3339" }
```

## REST API

All JSON. The frontend talks ONLY to the api-gateway at `/api/*`. The gateway strips
`/api`, validates JWT on protected routes, and forwards `X-Player-Id` and `X-Username`
headers to downstream services. Downstream services trust these headers (gateway is the
only ingress). Every service also exposes `GET /health` returning HTTP 200.

### auth-service (`/auth`, public)
- `POST /auth/register` `{email,username,password}` → `201 {token,user:{id,email,username}}`
- `POST /auth/login` `{email,password}` → `200 {token,user}`
- `GET /auth/me` (Bearer) → `{user}`
- JWT: HS256, claims `sub`=player_id (uuid), `username`, `email`, `iss`, `exp` (24h).

### game-session-service (`/game`, protected)
- `POST /game/session` → `201 {session_id, level:1}`
- `POST /game/event` `{session_id,level,type,points}` → `202` (produces `game.events`)
- `GET /game/health`

### profile-service (`/profile`, protected)
- `GET /profile/me` → `{player_id,username,total_score,games_played,levels_completed,best_level}`
  (lazy-creates the row on first call using `X-Player-Id`/`X-Username`)
- Consumes `score.events` to update `total_score`, `games_played`, `levels_completed`, `best_level`.

### leaderboard-service (`/leaderboard`, public read)
- `GET /leaderboard?level=all|1|2|3&limit=20` → `[{rank,player_id,username,score}]`
- Consumes `score.events`; keeps the best score per player (optionally per level).

### notification-service (`/notifications`, protected)
- `GET /notifications` → `[{code,title,ts,read}]` for the calling player
- Consumes `achievement.events`.

## Gateway routing

| Public path | Target |
|---|---|
| `/api/auth/*` | `auth-service:8081/auth/*` (public) |
| `/api/game/*` | `game-session-service:8082/game/*` (protected) |
| `/api/profile/*` | `profile-service:8000/profile/*` (protected) |
| `/api/leaderboard` | `leaderboard-service:8001/leaderboard` (public) |
| `/api/notifications` | `notification-service:8084/notifications` (protected) |

Protected = requires valid `Authorization: Bearer <jwt>`; gateway returns 401 otherwise.

## Scoring rules (scoring-service)

- Per `session_id`, accumulate score from `game.events`:
  - `coin` → +`points` (default 100)
  - `enemy` (stomp) → +`points` (default 200)
  - `goal` → emit `score.events` with `completed=true`, current accumulated score; also
    emit `achievement.events` `LEVEL_<n>_CLEAR`.
  - `death` → emit `score.events` with `completed=false`.
- Achievements: `FIRST_COIN` (first coin in a session), `COIN_MASTER` (≥10 coins),
  `LEVEL_1_CLEAR`/`LEVEL_2_CLEAR`/`LEVEL_3_CLEAR`, `GAME_COMPLETE` (level 3 goal).

## Game design (3 levels)

- 3D platformer. Player (a gopher) runs/jumps across platforms, collects coins, stomps
  enemies, reaches the goal flag. Each level increases difficulty.
- Level 1 "Green Hills": gentle, intro to controls. Level 2 "Cavern": gaps + more enemies.
  Level 3 "Sky Castle": moving platforms + most enemies.
- Controls: WASD/Arrows move, Space jump. HUD shows score, coins, level, lives.

## Health & ops conventions

- Every service: `GET /health` → 200, structured logging to stdout, non-root Docker user,
  multi-stage Docker build, graceful shutdown on SIGTERM, reads config from env.
- K8s: each service has Deployment + Service + liveness/readiness probes on `/health`.
