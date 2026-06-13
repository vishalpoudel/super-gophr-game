# Super Gopher Bros — Frontend

A 3D Mario-style platformer built with **React 19 + TypeScript + Vite**, rendered
with **Three.js** via `@react-three/fiber` and `@react-three/drei`, with **zustand**
for state and **axios** for API calls.

The frontend only ever talks to the **api-gateway** at `/api/*` (see
[`../docs/CONTRACT.md`](../docs/CONTRACT.md)). In dev, Vite proxies `/api` to
`http://localhost:8080`; in production, nginx proxies `/api` to `http://api-gateway:8080`.

## Controls

| Key | Action |
|---|---|
| `W` / `↑` | Move forward |
| `S` / `↓` | Move back |
| `A` / `←` | Move left |
| `D` / `→` | Move right |
| `Space` | Jump |

Stomp enemies from above to defeat them (+200). A side bump kills you. Grab coins
(+100), avoid falling off, and reach the green goal flag to clear the level.

## Game flow

1. **Auth** — register or log in. The JWT is stored in `localStorage` and attached
   as `Authorization: Bearer <token>`. `GET /auth/me` restores the session on reload.
2. **Play** — `POST /game/session` creates a session; a `start` event is sent. Coins,
   enemy stomps, the goal, and deaths each emit a `POST /game/event`.
3. Reaching the goal advances 1 → 2 → 3. Clearing level 3 shows **You Win!**.
   Death costs a life (3 to start); 0 lives = **Game Over**.
4. **Leaderboard** — `GET /leaderboard`, plus your `GET /profile/me` and
   achievements from `GET /notifications`.

Local score is a mirror of the backend (the scoring-service via Kafka is the
source of truth), as allowed by the contract.

## Run in dev

```bash
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` → `localhost:8080`,
so the api-gateway (and its downstream services) must be running for auth, sessions,
leaderboard, etc. The 3D game itself runs fully client-side; if event POSTs fail
they are swallowed so play continues.

## Build

```bash
npm run build      # tsc -b && vite build  → dist/
npm run preview    # serve the production build locally
```

## Docker

Multi-stage build (`node:24-alpine` → `nginx:alpine`, serving `dist/` on port 80):

```bash
docker build -t sgb-frontend .
docker run -p 8088:80 sgb-frontend
```

`nginx.conf` serves the SPA (falls back to `index.html`) and proxies `/api/` to
`http://api-gateway:8080` — adjust that upstream for your deployment network if needed.

## How levels are defined

Levels are **pure data** in [`src/levels/levels.ts`](src/levels/levels.ts), typed by
[`src/levels/types.ts`](src/levels/types.ts). Each `Level` declares:

- `theme` — background/fog/ground colors, ambient + sun light (distinct per level).
- `spawn` — player start `[x, y, z]`; `killY` — fall-out threshold.
- `platforms` — boxes (`position` center, `size` full extents, `color`). Add an
  optional `move: { axis, range, speed }` to make a platform oscillate (the player
  rides it). Level 3 uses these.
- `coins` — positions of rotating collectibles (+100 each).
- `enemies` — `position`, patrol `axis` (`x`/`z`), `range`, `speed`. Stompable (+200).
- `goal` — the flag position that ends the level.

To add or tweak a level, edit the data array — no renderer changes needed. The three
shipped levels follow the contract: **Green Hills** (easy), **Cavern** (gaps + more
enemies, dark theme), **Sky Castle** (moving platforms + most enemies, sky theme).

## Project structure

```
src/
  api/          axios client, typed endpoint wrappers, contract types
  components/    UI screens + HUD (Auth, MainMenu, Leaderboard, GameView, Hud, GameCanvas)
  game/          r3f scene + kinematic physics (Player, Gopher, Platform, Coin, Enemy, GoalFlag, LevelScene)
  levels/        level data + types
  store/         zustand stores (auth, game)
  styles/        global CSS
```
