"""Async Postgres access via asyncpg with a simple connection pool."""
from __future__ import annotations

import asyncpg

from .config import settings

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS leaderboard (
    player_id  uuid        NOT NULL,
    level      int         NOT NULL,
    username   text        NOT NULL,
    best_score int         NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (player_id, level)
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
        # asyncpg understands the sslmode query parameter, so the DATABASE_URL
        # from the contract works as-is.
        self._pool = await asyncpg.create_pool(dsn=settings.database_url)

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.close()
            self._pool = None

    async def create_tables(self) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(CREATE_TABLE_SQL)

    async def record_score(
        self, player_id: str, level: int, username: str, score: int
    ) -> None:
        """Upsert the per-level best, then recompute the level=0 'overall' row.

        The level=0 row stores the player's MAX best_score across all real
        levels (>=1). This is the documented "overall" aggregate.
        """
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                # Upsert the per-level best score, keeping the MAX.
                await conn.execute(
                    """
                    INSERT INTO leaderboard (player_id, level, username, best_score, updated_at)
                    VALUES ($1, $2, $3, $4, now())
                    ON CONFLICT (player_id, level) DO UPDATE
                    SET best_score = GREATEST(leaderboard.best_score, EXCLUDED.best_score),
                        username   = EXCLUDED.username,
                        updated_at = now()
                    """,
                    player_id,
                    level,
                    username,
                    score,
                )

                # Recompute the overall (level=0) row = MAX best across levels >= 1.
                overall = await conn.fetchval(
                    """
                    SELECT COALESCE(MAX(best_score), 0)
                    FROM leaderboard
                    WHERE player_id = $1 AND level >= 1
                    """,
                    player_id,
                )
                await conn.execute(
                    """
                    INSERT INTO leaderboard (player_id, level, username, best_score, updated_at)
                    VALUES ($1, 0, $2, $3, now())
                    ON CONFLICT (player_id, level) DO UPDATE
                    SET best_score = EXCLUDED.best_score,
                        username   = EXCLUDED.username,
                        updated_at = now()
                    """,
                    player_id,
                    username,
                    overall,
                )

    async def top_scores(self, level: int, limit: int) -> list[asyncpg.Record]:
        async with self.pool.acquire() as conn:
            return await conn.fetch(
                """
                SELECT player_id, username, best_score
                FROM leaderboard
                WHERE level = $1
                ORDER BY best_score DESC, updated_at ASC
                LIMIT $2
                """,
                level,
                limit,
            )


db = Database()
