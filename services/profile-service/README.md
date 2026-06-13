# profile-service

Super Gopher Bros profile microservice (Python 3.14, FastAPI).

- **Port:** 8000
- **Database:** `profiledb` (via `DATABASE_URL`)
- **Kafka topic consumed:** `score.events`

## What it does

Sits behind the api-gateway, which is the only ingress. It trusts the
`X-Player-Id` and `X-Username` request headers injected by the gateway.

Maintains a `profiles` table:

```
profiles(player_id uuid pk, username text, total_score int default 0,
         games_played int default 0, levels_completed int default 0,
         best_level int default 0, updated_at timestamptz)
```

### score.events handling

Upsert by `player_id`:

- **completed = true:** `games_played += 1`, `total_score += score`,
  `levels_completed = max(levels_completed, level)`,
  `best_level = max(best_level, level)`.
- **completed = false:** `games_played += 1` only (score is not added,
  `levels_completed` unchanged). `best_level = max(best_level, level)` still
  applies.

## REST API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | `{"status":"ok"}` |
| GET | `/profile/me` | Reads `X-Player-Id`/`X-Username`, lazy-creates the row if missing |

`/profile/me` response:

```json
{
  "player_id": "uuid",
  "username": "str",
  "total_score": 0,
  "games_played": 0,
  "levels_completed": 0,
  "best_level": 0
}
```

## Configuration (environment)

| Var | Default |
|---|---|
| `KAFKA_BROKERS` | `kafka:9092` |
| `DATABASE_URL` | `postgres://postgres:postgres@postgres:5432/profiledb?sslmode=disable` |
| `PORT` | `8000` |

## Run locally

```bash
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## Docker

```bash
docker build -t profile-service .
docker run -p 8000:8000 \
  -e DATABASE_URL=postgres://postgres:postgres@postgres:5432/profiledb?sslmode=disable \
  -e KAFKA_BROKERS=kafka:9092 \
  profile-service
```

The Kafka consumer runs as an asyncio background task started in the FastAPI
lifespan handler and is shut down cleanly on SIGTERM. Tables are created on
startup.
