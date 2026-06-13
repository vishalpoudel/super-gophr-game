# notification-service

Node 24 / TypeScript microservice for **Super Gopher Bros**. Consumes
`achievement.events` from Kafka into Postgres and serves a player's notifications
over REST per `docs/CONTRACT.md`.

## Behaviour

- **Consumes** `achievement.events` (kafkajs, groupId `notification-service`).
- **Stores** into Postgres `notificationdb`, table `notifications`:
  `id serial pk, player_id uuid, code text, title text, read boolean default false, ts timestamptz`.
  The table is created on startup.
- **Endpoints** (Express on `0.0.0.0:8084`):
  - `GET /notifications` -> `[{code,title,ts,read}]` for the calling player,
    ordered `ts DESC`. The player is identified by the trusted `X-Player-Id`
    header forwarded by the gateway (401 if absent).
  - `GET /health` -> `200 {"status":"ok"}`.
- **Graceful shutdown**: on `SIGTERM`/`SIGINT` it closes the HTTP server,
  disconnects the Kafka consumer, and ends the pg pool.

## Configuration

| Env | Default | Meaning |
|-----|---------|---------|
| `PORT` | `8084` | HTTP listen port |
| `KAFKA_BROKERS` | `kafka:9092` | comma-separated Kafka brokers |
| `DATABASE_URL` | `postgres://postgres:postgres@postgres:5432/notificationdb?sslmode=disable` | Postgres connection string |

## Scripts

```sh
npm install
npm run build        # tsc -> dist/
npm start            # node dist/index.js
npm run dev          # tsx watch src/index.ts
npm run typecheck    # tsc --noEmit
```

## Docker

```sh
docker build -t supergopherbros-notification .
docker run --rm -p 8084:8084 \
  -e KAFKA_BROKERS=kafka:9092 \
  -e DATABASE_URL=postgres://postgres:postgres@postgres:5432/notificationdb?sslmode=disable \
  supergopherbros-notification
```

## Source layout

- `src/index.ts` — startup, HTTP listen, consumer start, SIGTERM shutdown.
- `src/config.ts` — env-driven config.
- `src/db.ts` — pg pool, schema init, queries.
- `src/consumer.ts` — kafkajs consumer for `achievement.events`.
- `src/server.ts` — Express app (`/notifications`, `/health`).
