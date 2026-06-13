# Super Gopher Bros

A 3D Mario-style platformer built as a **polyglot, event-driven microservices**
system and deployable to **AWS EKS**. Play as a gopher: run, jump, collect coins,
stomp enemies and reach the goal flag across three levels of increasing difficulty.

This repository contains the game services, the React/Three.js frontend, and all
**infrastructure-as-code** (local Docker Compose, Kubernetes manifests for EKS, and
Terraform for the AWS platform).

> The authoritative integration contract — ports, env vars, Kafka topics, event
> schemas and REST shapes — lives in [`docs/CONTRACT.md`](docs/CONTRACT.md). It is
> the source of truth; everything here is consistent with it.

## Architecture at a glance

| Service | Language / runtime | Port | Role | Data / events |
|---|---|---|---|---|
| **frontend** | React 19 + Vite + Three.js (nginx) | 80 (→ host 3000) | The 3D game client | Calls gateway `/api/*` |
| **api-gateway** | Go 1.26 | 8080 | Single ingress; JWT validation; routing | — |
| **auth-service** | Go 1.26 | 8081 | Register/login, issues HS256 JWTs | `authdb` |
| **game-session-service** | Go 1.26 | 8082 | Game sessions; emits gameplay events | produces `game.events` |
| **scoring-service** | Rust (edition 2024) | 8083 | Accumulates score, computes achievements | `game.events` → `score.events`, `achievement.events` |
| **profile-service** | Python 3.14 | 8000 | Player profile / stats | `profiledb`; consumes `score.events` |
| **leaderboard-service** | Python 3.14 | 8001 | Per-level + global rankings | `leaderboarddb`; consumes `score.events` |
| **notification-service** | Node 24 / TS | 8084 | Achievement notifications | `notificationdb`; consumes `achievement.events` |

Backing infrastructure: **PostgreSQL** (one DB per stateful service) and **Kafka**
(3 topics). See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for diagrams.

## Quickstart (local)

Requires Docker + Docker Compose.

```bash
# from the repo root
make up        # docker compose -f infra/docker-compose.yml up --build -d
```

Then open **http://localhost:3000**. The API gateway is on **http://localhost:8080**.

```bash
make ps        # see what's running
make logs      # tail all logs  (make logs S=auth-service for one service)
make down      # stop
make reset     # stop and wipe Postgres + Kafka volumes
```

See [`docs/LOCAL-DEV.md`](docs/LOCAL-DEV.md) for registering, playing, and resetting.

## Repository layout

```
game2/
├── README.md                  # you are here
├── Makefile                   # up / down / logs / ps / eks-* targets
├── .gitignore
├── frontend/                  # React + Three.js client (built elsewhere)
├── services/                  # 7 backend microservices (built elsewhere)
│   ├── api-gateway/           #   each contains its own Dockerfile
│   ├── auth-service/
│   ├── game-session-service/
│   ├── scoring-service/
│   ├── notification-service/
│   ├── profile-service/
│   └── leaderboard-service/
├── infra/
│   ├── docker-compose.yml     # full local stack
│   ├── postgres/init.sql      # creates the 4 databases
│   ├── k8s/                   # raw Kubernetes manifests + kustomization (EKS)
│   └── terraform/             # VPC + EKS + ECR (+ optional RDS / MSK)
└── docs/
    ├── CONTRACT.md            # SOURCE OF TRUTH (do not edit casually)
    ├── ARCHITECTURE.md        # services, request flow, Kafka event flow
    ├── INFRASTRUCTURE.md      # every infra component explained
    ├── DEPLOYMENT-EKS.md      # PRIMARY prod deploy guide (EKS)
    ├── DEPLOYMENT-ECS.md      # alternative prod path (ECS Fargate + MSK + RDS)
    ├── LOCAL-DEV.md           # local workflow
    └── GAME-DESIGN.md         # levels, controls, scoring, achievements
```

## Documentation

- [Contract (source of truth)](docs/CONTRACT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Infrastructure](docs/INFRASTRUCTURE.md)
- [Deploy to EKS (primary)](docs/DEPLOYMENT-EKS.md)
- [Deploy to ECS Fargate (alternative)](docs/DEPLOYMENT-ECS.md)
- [Local development](docs/LOCAL-DEV.md)
- [Game design](docs/GAME-DESIGN.md)

## License

Internal project — see your organization's policy.
