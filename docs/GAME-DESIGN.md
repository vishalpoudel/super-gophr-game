# Game design

Super Gopher Bros is a 3D Mario-style platformer. You play a **gopher** who runs
and jumps across platforms, collects coins, stomps enemies, and reaches the goal
flag at the end of each level. This mirrors the rules in
[`CONTRACT.md`](CONTRACT.md); the scoring/achievement logic lives in the
**scoring-service** (Rust).

## Controls

| Input | Action |
|---|---|
| **W / A / S / D** or **Arrow keys** | Move |
| **Space** | Jump |

The HUD shows **score**, **coins**, **level**, and **lives**.

## Levels

Three levels of increasing difficulty. Each level emits its events tagged with the
`level` number, and clearing one awards a `LEVEL_<n>_CLEAR` achievement.

1. **Level 1 — "Green Hills"**: gentle introduction to the controls. Easy jumps,
   few enemies, plenty of coins to learn the scoring loop.
2. **Level 2 — "Cavern"**: introduces **gaps** (mis-timed jumps mean death) and
   **more enemies** to stomp.
3. **Level 3 — "Sky Castle"**: **moving platforms** and the **most enemies**.
   Reaching the goal here also completes the game (`GAME_COMPLETE`).

## Gameplay events

The game client (via the gateway → game-session-service) emits `game.events` of
these types (see the contract schema):

| Type | Meaning |
|---|---|
| `start` | A session/level begins |
| `coin` | Collected a coin |
| `enemy` | Stomped an enemy |
| `goal` | Reached the goal flag (level cleared) |
| `death` | Lost a life (fell in a gap / hit by enemy) |

## Scoring

The scoring-service accumulates a score per `session_id` from `game.events`:

| Event | Score effect |
|---|---|
| `coin` | **+points** (default **100**) |
| `enemy` (stomp) | **+points** (default **200**) |
| `goal` | Emits `score.events` with `completed=true` and the accumulated score |
| `death` | Emits `score.events` with `completed=false` |

`score.events` are consumed by:

- **leaderboard-service** — keeps the best score per player (optionally per
  level); served via `GET /api/leaderboard?level=all|1|2|3&limit=20`.
- **profile-service** — updates `total_score`, `games_played`,
  `levels_completed`, and `best_level`; served via `GET /api/profile/me`.

## Achievements

Earned achievements are emitted on `achievement.events` by the scoring-service and
delivered to players by the notification-service (`GET /api/notifications`).

| Code | Earned when |
|---|---|
| `FIRST_COIN` | First coin collected in a session |
| `COIN_MASTER` | Collected ≥ 10 coins |
| `LEVEL_1_CLEAR` | Reached the goal on level 1 |
| `LEVEL_2_CLEAR` | Reached the goal on level 2 |
| `LEVEL_3_CLEAR` | Reached the goal on level 3 |
| `GAME_COMPLETE` | Reached the goal on level 3 (finished the game) |

## Event → reward flow (summary)

```
play → game.events ─► scoring-service ─┬─► score.events ─► leaderboard + profile
                                       └─► achievement.events ─► notifications
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full event diagram.
