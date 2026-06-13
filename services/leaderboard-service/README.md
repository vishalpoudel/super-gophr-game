# leaderboard-service

Super Gopher Bros leaderboard microservice (Python 3.14, FastAPI).

- **Port:** 8001
- **Database:** `leaderboarddb` (via `DATABASE_URL`)
- **Kafka topic consumed:** `score.events`

## What it does

Consumes `score.events` from Kafka and maintains a `leaderboard` table:

```
leaderboard(player_id uuid, level int, username text,
            best_score int, updated_at timestamptz,
            primary key(player_id, level))
```

On every score event it upserts the row for `(player_id, level)` keeping the
**MAX** `best_score` seen for that pair.

### Overall (`level = 0`) aggregate

A synthetic `level = 0` row stores each player's **maximum `best_score` across
all real levels (level >= 1)**. It is recomputed on each event. The
`/leaderboard?level=all` query reads these `level = 0` rows. This is the
simplest correct "overall best" behavior.

## REST API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | `{"status":"ok"}` |
| GET | `/leaderboard?level=all\|1\|2\|3&limit=20` | Top scores, ordered by score desc |

`/leaderboard` returns a JSON array:

```json
[{"rank": 1, "player_id": "uuid", "username": "str", "score": 0}]
```

`rank` is 1-based by position. `level=all` uses the `level=0` aggregate rows.
`limit` defaults to 20 (1..100).

## Configuration (environment)

| Var | Default |
|---|---|
| `KAFKA_BROKERS` | `kafka:9092` |
| `DATABASE_URL` | `postgres://postgres:postgres@postgres:5432/leaderboarddb?sslmode=disable` |
| `PORT` | `8001` |

## Run locally

```bash
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8001
```

## Docker

```bash
docker build -t leaderboard-service .
docker run -p 8001:8001 \
  -e DATABASE_URL=postgres://postgres:postgres@postgres:5432/leaderboarddb?sslmode=disable \
  -e KAFKA_BROKERS=kafka:9092 \
  leaderboard-service
```

The Kafka consumer runs as an asyncio background task started in the FastAPI
lifespan handler and is shut down cleanly on SIGTERM. Tables are created on
startup.
