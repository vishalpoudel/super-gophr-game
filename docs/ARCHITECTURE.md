# Architecture

Super Gopher Bros is a **polyglot, event-driven microservices** system. The
frontend talks only to the API gateway; gameplay produces a stream of Kafka
events that fan out to the scoring, leaderboard, profile and notification
services. All contract details (ports, env, topics, schemas) are in
[`CONTRACT.md`](CONTRACT.md).

## Why these technologies

- **Polyglot** — each service uses the language best suited to its job and lets
  different teams work independently: latency-sensitive gameplay paths in **Go**
  (gateway, auth, sessions), CPU-bound score/achievement computation in **Rust**
  (scoring), rapid data/query services in **Python** (profile, leaderboard), and
  an I/O-bound notification consumer in **Node/TypeScript**.
- **Event-driven (Kafka)** — gameplay is a high-frequency stream. Decoupling
  producers from consumers via topics means scoring, leaderboard, profile and
  notifications all react to the *same* events without the game path waiting on
  them. Services scale, fail and deploy independently; new consumers can be added
  without touching producers. It also gives a natural buffer under load spikes.

## Services and data stores

| Service | Lang | Port | Persists to | Kafka role |
|---|---|---|---|---|
| frontend | React/Three.js (nginx) | 80 | — | — |
| api-gateway | Go | 8080 | — | — |
| auth-service | Go | 8081 | `authdb` | — |
| game-session-service | Go | 8082 | — | produces `game.events` |
| scoring-service | Rust | 8083 | in-memory per session | consumes `game.events`; produces `score.events`, `achievement.events` |
| profile-service | Python | 8000 | `profiledb` | consumes `score.events` |
| leaderboard-service | Python | 8001 | `leaderboarddb` | consumes `score.events` |
| notification-service | Node/TS | 8084 | `notificationdb` | consumes `achievement.events` |

Each stateful service owns its own database (database-per-service); there are no
cross-service DB reads — integration happens via REST (through the gateway) or
Kafka events.

## Request flow (synchronous path)

The frontend only ever calls the gateway under `/api/*`. The gateway strips
`/api`, validates the JWT on protected routes, and forwards `X-Player-Id` /
`X-Username` headers downstream (downstream services trust these because the
gateway is the only ingress).

```
  Browser (React + Three.js)
        │  HTTPS  /api/*
        ▼
  ┌───────────────┐
  │  api-gateway  │  (Go, :8080)  — JWT validate, strip /api, route
  └───────────────┘
     │      │       │            │              │
     │      │       │            │              └────────────► notification-service :8084  (/notifications, protected)
     │      │       │            └───────────────────────────► leaderboard-service  :8001  (/leaderboard, public read)
     │      │       └────────────────────────────────────────► profile-service      :8000  (/profile, protected)
     │      └────────────────────────────────────────────────► game-session-service :8082  (/game, protected)
     └───────────────────────────────────────────────────────► auth-service         :8081  (/auth, public)
                                                                      │
                                                              issues HS256 JWT (sub=player_id)
```

Routing table (from the contract):

| Public path | Target | Auth |
|---|---|---|
| `/api/auth/*` | auth-service:8081 | public |
| `/api/game/*` | game-session-service:8082 | protected |
| `/api/profile/*` | profile-service:8000 | protected |
| `/api/leaderboard` | leaderboard-service:8001 | public read |
| `/api/notifications` | notification-service:8084 | protected |

## Event flow (asynchronous path)

Playing the game drives the event pipeline. A goal/death triggers scoring to emit
score and achievement events, which the read-side services consume.

```
 Browser ──/api/game/event──► api-gateway ──► game-session-service
                                                     │ produces
                                                     ▼
                                           ┌──────────────────┐
                                           │  game.events     │  (Kafka topic)
                                           └──────────────────┘
                                                     │ consumes
                                                     ▼
                                            ┌──────────────────┐
                                            │  scoring-service │  (Rust)
                                            │  accumulate per  │
                                            │  session_id      │
                                            └──────────────────┘
                                            produces │        │ produces
                              ┌──────────────────────┘        └───────────────────────┐
                              ▼                                                        ▼
                   ┌──────────────────┐                                   ┌────────────────────────┐
                   │  score.events    │                                   │  achievement.events    │
                   └──────────────────┘                                   └────────────────────────┘
                       │            │                                                  │ consumes
              consumes │            │ consumes                                         ▼
                       ▼            ▼                                       ┌────────────────────────┐
          ┌──────────────────┐  ┌─────────────────────┐                    │  notification-service  │
          │ leaderboard-svc  │  │   profile-service   │                    │  store achievement →   │
          │  rank by score   │  │  totals, best level │                    │   notificationdb       │
          │  → leaderboarddb │  │   → profiledb       │                    └────────────────────────┘
          └──────────────────┘  └─────────────────────┘
```

### Event schemas (see CONTRACT.md for full JSON)

- **`game.events`** — produced by game-session-service per gameplay event
  (`start|coin|enemy|goal|death`), consumed by scoring-service.
- **`score.events`** — produced by scoring-service on `goal` (`completed=true`)
  or `death` (`completed=false`); consumed by leaderboard-service and
  profile-service.
- **`achievement.events`** — produced by scoring-service when an achievement is
  earned (`FIRST_COIN`, `COIN_MASTER`, `LEVEL_<n>_CLEAR`, `GAME_COMPLETE`);
  consumed by notification-service.

### Scoring logic (scoring-service)

Per `session_id`, accumulate: `coin` → +points (default 100), `enemy` (stomp) →
+points (default 200). On `goal`, emit `score.events{completed:true}` with the
accumulated score plus a `LEVEL_<n>_CLEAR` achievement (and `GAME_COMPLETE` at
level 3). On `death`, emit `score.events{completed:false}`. See
[`GAME-DESIGN.md`](GAME-DESIGN.md).

## Deployment topology

- **Local**: Docker Compose — all 8 containers + Postgres + single-node KRaft
  Kafka on one bridge network. See [`LOCAL-DEV.md`](LOCAL-DEV.md).
- **Prod (primary)**: AWS EKS — services as Deployments behind ClusterIP
  Services, an ALB Ingress, Postgres (RDS recommended), Kafka (Strimzi operator
  in-cluster, or Amazon MSK). See [`INFRASTRUCTURE.md`](INFRASTRUCTURE.md) and
  [`DEPLOYMENT-EKS.md`](DEPLOYMENT-EKS.md).
- **Prod (alternative)**: ECS Fargate + MSK + RDS. See
  [`DEPLOYMENT-ECS.md`](DEPLOYMENT-ECS.md).
