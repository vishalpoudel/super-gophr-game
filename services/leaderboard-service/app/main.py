"""FastAPI app for the leaderboard-service."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Query

from .config import settings
from .consumer import consumer
from .db import db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("leaderboard")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.connect()
    await db.create_tables()
    await consumer.start()
    logger.info("leaderboard-service started")
    try:
        yield
    finally:
        await consumer.stop()
        await db.close()
        logger.info("leaderboard-service stopped")


app = FastAPI(title="leaderboard-service", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/leaderboard")
async def leaderboard(
    level: Literal["all", "1", "2", "3"] = Query("all"),
    limit: int = Query(20, ge=1, le=100),
) -> list[dict]:
    # level=all maps to the level=0 aggregate rows.
    level_value = 0 if level == "all" else int(level)
    rows = await db.top_scores(level_value, limit)
    return [
        {
            "rank": idx + 1,
            "player_id": str(row["player_id"]),
            "username": row["username"],
            "score": row["best_score"],
        }
        for idx, row in enumerate(rows)
    ]


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=settings.host, port=settings.port)
