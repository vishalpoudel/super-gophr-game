"""Async Postgres access via asyncpg with a simple connection pool."""
from __future__ import annotations

import asyncpg

from .config import settings

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS profiles (
    player_id        uuid        PRIMARY KEY,
    username         text        NOT NULL,
    total_score      int         NOT NULL DEFAULT 0,
    games_played     int         NOT NULL DEFAULT 0,
    levels_completed int         NOT NULL DEFAULT 0,
    best_level       int         NOT NULL DEFAULT 0,
    updated_at       timestamptz NOT NULL DEFAULT now()
);
"""


class Database:
    """Holds the asyncpg pool and exposes the SQL operations the app needs."""

    def __init__(self) -> None:
        self._pool: asyncpg.Pool | None = None

    @property
    def pool(self) -> asyncpg.Pool:
        if self._pool is None:
            raise RuntimeError("Database pool is not initialized")
        return self._pool

    async def connect(self) -> None:
        self._pool = await asyncpg.create_pool(dsn=settings.database_url)

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.close()
            self._pool = None

    async def create_tables(self) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(CREATE_TABLE_SQL)

    async def get_or_create_profile(
        self, player_id: str, username: str
    ) -> asyncpg.Record:
        """Lazy-create the profile row if missing, then return it."""
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO profiles (player_id, username, updated_at)
                VALUES ($1, $2, now())
                ON CONFLICT (player_id) DO UPDATE
                SET username = EXCLUDED.username,
                    updated_at = now()
                """,
                player_id,
                username,
            )
            return await conn.fetchrow(
                "SELECT * FROM profiles WHERE player_id = $1", player_id
            )

    async def apply_score_event(
        self,
        player_id: str,
        username: str,
        level: int,
        score: int,
        completed: bool,
    ) -> None:
        """Apply a score.events update, upserting by player_id.

        Per the contract:
        - completed=true: increment games_played, add score to total_score,
          levels_completed = max(levels_completed, level),
          best_level = max(best_level, level).
        - completed=false: just increment games_played (score is NOT added,
          levels_completed unchanged), best_level = max(best_level, level).
        """
        # Only add score / advance levels_completed when the run was completed.
        applied_score = score if completed else 0
        completed_level = level if completed else 0
        async with self.pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO profiles (
                    player_id, username, total_score, games_played,
                    levels_completed, best_level, updated_at
                )
                VALUES ($1, $2, $3, 1, $4, $5, now())
                ON CONFLICT (player_id) DO UPDATE
                SET username         = EXCLUDED.username,
                    total_score      = profiles.total_score + EXCLUDED.total_score,
                    games_played     = profiles.games_played + 1,
                    levels_completed = GREATEST(profiles.levels_completed, EXCLUDED.levels_completed),
                    best_level       = GREATEST(profiles.best_level, EXCLUDED.best_level),
                    updated_at       = now()
                """,
                player_id,
                username,
                applied_score,
                completed_level,
                level,
            )


db = Database()
