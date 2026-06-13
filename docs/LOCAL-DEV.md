# Local development

Run the entire Super Gopher Bros stack on your machine with Docker Compose. All
ports, env and topics match [`CONTRACT.md`](CONTRACT.md).

## Prerequisites

- Docker + Docker Compose (Docker Desktop on Windows/macOS, or Docker Engine +
  the compose plugin on Linux).
- ~4 GB free RAM (Postgres + Kafka + 8 services).

## Start

From the repo root:

```bash
make up                 # docker compose -f infra/docker-compose.yml up --build -d
```

First run builds all images (Go, Rust, Python, Node, nginx), so it takes a few
minutes. Subsequent runs are fast.

## Ports

| URL | What |
|---|---|
| http://localhost:3000 | **Frontend** (the game) |
| http://localhost:8080 | **api-gateway** (`/api/*`, `/health`) |
| localhost:8081 | auth-service |
| localhost:8082 | game-session-service |
| localhost:8083 | scoring-service (health/metrics) |
| localhost:8084 | notification-service |
| localhost:8000 | profile-service |
| localhost:8001 | leaderboard-service |
| localhost:5432 | Postgres (`postgres`/`postgres`) |
| localhost:9092 | Kafka (`kafka:9092` inside the network) |

Play the game at **http://localhost:3000**.

## Register and play

The frontend talks only to the gateway at `/api/*`. To exercise the API directly:

```bash
# Register (returns a JWT)
curl -s -X POST http://localhost:8080/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"gopher@example.com","username":"gopher","password":"hunter2"}'

# Save the token from the response, then:
TOKEN=<paste-jwt>

# Start a game session (protected)
curl -s -X POST http://localhost:8080/api/game/session \
  -H "Authorization: Bearer $TOKEN"

# Send a gameplay event (produces game.events → scoring → score/achievement events)
curl -s -X POST http://localhost:8080/api/game/event \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"session_id":"<id>","level":1,"type":"coin","points":100}'

# Reach the goal to complete the level
curl -s -X POST http://localhost:8080/api/game/event \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"session_id":"<id>","level":1,"type":"goal","points":0}'

# Read derived state
curl -s "http://localhost:8080/api/leaderboard?level=all&limit=20"
curl -s http://localhost:8080/api/profile/me        -H "Authorization: Bearer $TOKEN"
curl -s http://localhost:8080/api/notifications      -H "Authorization: Bearer $TOKEN"
```

In the browser you just register/login, then use **WASD/Arrows** to move and
**Space** to jump — see [`GAME-DESIGN.md`](GAME-DESIGN.md).

## Logs

```bash
make logs                    # tail everything
make logs S=auth-service     # one service
make logs S=scoring-service  # watch scoring consume game.events
make ps                      # what's running + health
```

## Inspect Postgres / Kafka

```bash
# Postgres
docker exec -it sgb-postgres psql -U postgres -c '\l'      # list databases
docker exec -it sgb-postgres psql -U postgres -d authdb -c '\dt'

# Kafka topics
docker exec -it sgb-kafka /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server localhost:9092 --list

# Consume a topic to watch events flow
docker exec -it sgb-kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 --topic score.events --from-beginning
```

## Stop / reset

```bash
make down      # stop containers, KEEP data volumes
make reset     # stop AND wipe Postgres + Kafka volumes (fresh databases next up)
make clean     # remove containers + locally built images
```

Use `make reset` when you want a clean slate (e.g. databases got into a bad
state) — on the next `make up`, `infra/postgres/init.sql` recreates the four
databases.

## Troubleshooting

- **A service restarts / unhealthy**: `make logs S=<service>`. Services that need
  Kafka or Postgres wait for those healthchecks via `depends_on`; the first boot
  can take a moment.
- **Kafka not ready**: `make logs S=kafka`; the broker advertises `kafka:9092`
  on the internal network — services use `KAFKA_BROKERS=kafka:9092`, not
  `localhost`.
- **Port already in use**: stop whatever owns 3000/8080/5432/9092 locally, or
  change the host-side port mapping in `infra/docker-compose.yml`.
- **Rebuild one service after a code change**:
  `docker compose -f infra/docker-compose.yml up --build -d <service>`.
