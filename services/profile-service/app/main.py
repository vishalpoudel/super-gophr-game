"""FastAPI app for the profile-service."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Header, HTTPException

from .config import settings
from .consumer import consumer
from .db import db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("profile")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.connect()
    await db.create_tables()
    await consumer.start()
    logger.info("profile-service started")
    try:
        yield
    finally:
        await consumer.stop()
        await db.close()
        logger.info("profile-service stopped")


app = FastAPI(title="profile-service", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/profile/me")
async def profile_me(
    x_player_id: str | None = Header(default=None, alias="X-Player-Id"),
    x_username: str | None = Header(default=None, alias="X-Username"),
) -> dict:
    # The gateway is the only ingress and injects these trusted headers.
    if not x_player_id:
        raise HTTPException(status_code=400, detail="Missing X-Player-Id header")

    row = await db.get_or_create_profile(x_player_id, x_username or "")
    return {
        "player_id": str(row["player_id"]),
        "username": row["username"],
        "total_score": row["total_score"],
        "games_played": row["games_played"],
        "levels_completed": row["levels_completed"],
        "best_level": row["best_level"],
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=settings.host, port=settings.port)
