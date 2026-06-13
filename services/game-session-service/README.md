# game-session-service

Go 1.26 microservice for **Super Gopher Bros**. It creates stateless game
sessions and records game events, producing them to the Kafka topic
`game.events` for consumption by the scoring-service.

The service sits behind the api-gateway, which validates the JWT and injects the
`X-Player-Id` and `X-Username` headers. Those headers are trusted.

- Module: `github.com/supergopherbros/game-session-service`
- Port: `8082`
- Router: standard `net/http` `ServeMux` (Go 1.22+ method patterns)
- Kafka: `github.com/segmentio/kafka-go`
- UUIDs: `github.com/google/uuid`

## Endpoints

| Method | Path | Description | Response |
|---|---|---|---|
| POST | `/game/session` | Create a new (stateless) session | `201 {"session_id":"<uuid>","level":1}` |
| POST | `/game/event` | Record a game event, produce to Kafka | `202` |
| GET | `/game/health` | Health check | `200` |
| GET | `/health` | Health check | `200` |

### POST /game/event

Request body:

```json
{ "session_id": "<uuid>", "level": 1, "type": "coin", "points": 100 }
```

Validation:

- `session_id` — required, must be a valid uuid.
- `type` — must be one of `start`, `coin`, `enemy`, `goal`, `death`.
- `level` — must be in `1..3`.

The service builds a `game.events` message and produces it to Kafka keyed by
`session_id`:

```json
{ "event_id": "uuid", "session_id": "uuid", "player_id": "uuid",
  "username": "str", "level": 1, "type": "coin", "points": 100, "ts": "rfc3339" }
```

`event_id` is a freshly generated uuid, `player_id`/`username` come from the
`X-Player-Id`/`X-Username` headers, and `ts` is the current time in RFC3339.

## Configuration

| Var | Default | Description |
|---|---|---|
| `KAFKA_BROKERS` | `kafka:9092` | Comma-separated Kafka broker addresses |
| `PORT` | `8082` | HTTP listen port |

Auto topic creation is enabled for dev.

## Run locally

```sh
go mod download
go run .
```

## Build & run with Docker

```sh
docker build -t game-session-service .
docker run --rm -p 8082:8082 -e KAFKA_BROKERS=host.docker.internal:9092 game-session-service
```

The image is a multi-stage build (`golang:1.26-alpine` → distroless static,
non-root) exposing port `8082`.

## Operational notes

- Structured JSON logging to stdout via `log/slog`.
- Graceful shutdown on `SIGINT`/`SIGTERM`: drains the HTTP server and closes the
  Kafka writer.
