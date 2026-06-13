# scoring-service

Rust microservice for **Super Gopher Bros**. Consumes the `game.events` Kafka topic,
maintains per-session score/coin/achievement state in memory, and produces
`score.events` and `achievement.events` per `docs/CONTRACT.md`.

## Behaviour

- **Consumes** `game.events` (consumer group `scoring-service`).
- **Produces** `score.events` and `achievement.events`.
- **Health**: `GET /health` -> `200 ok` on port **8083** (axum), served concurrently
  with the Kafka consume loop.

### Scoring rules (from the contract)

| event   | effect |
|---------|--------|
| `coin`  | score += `points` (default **100** when `points == 0`); coin count += 1 |
| `enemy` | score += `points` (default **200** when `points == 0`) |
| `goal`  | produce `score.events` `{completed:true, score:current}`; achievement `LEVEL_<n>_CLEAR`; if `level == 3` also `GAME_COMPLETE` |
| `death` | produce `score.events` `{completed:false, score:current}` |

Achievements: `FIRST_COIN` (first coin in a session), `COIN_MASTER` (>= 10 coins),
`LEVEL_<n>_CLEAR`, `GAME_COMPLETE`. **Each achievement is emitted at most once per
session.**

## State model

State is held entirely **in memory**: `HashMap<session_id, {score, coins,
achievements_emitted}>` behind a `tokio::Mutex`. This makes the service **single-replica**
— horizontal scaling would split a session's events across replicas and corrupt
accumulation. Fine for this skeleton; a durable/partitioned store is needed for HA.

## Configuration

| Env | Default | Meaning |
|-----|---------|---------|
| `KAFKA_BROKERS` | `kafka:9092` | Kafka bootstrap servers |
| `RUST_LOG` | `info` | tracing/`EnvFilter` directive |

## librdkafka

`rdkafka` wraps the C library **librdkafka**. This service **dynamically links the
system librdkafka** (no source build): the Docker build stage installs
`librdkafka-dev` and the runtime stage installs `librdkafka1`. This keeps build times
and the final image small. (Alternatives: rdkafka's `cmake-build`/`dynamic-linking`
features to vendor/build it — not used here.)

## Build & run

```sh
# local (requires librdkafka + headers installed, e.g. apt install librdkafka-dev)
cargo run

# tests
cargo test

# docker
docker build -t supergopherbros-scoring .
docker run --rm -p 8083:8083 -e KAFKA_BROKERS=kafka:9092 supergopherbros-scoring
```

## Source layout

- `src/main.rs` — wiring: tracing init, spawn health server + consume loop.
- `src/model.rs` — `GameEvent` / `ScoreEvent` / `AchievementEvent` schemas.
- `src/scoring.rs` — in-memory `Engine` + scoring rules (unit-tested).
- `src/producer.rs` — rdkafka `FutureProducer` wrapper.
- `src/health.rs` — axum `/health` server.
