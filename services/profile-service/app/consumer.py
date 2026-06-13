"""Kafka consumer for score.events, run as an asyncio background task."""
from __future__ import annotations

import asyncio
import json
import logging

from aiokafka import AIOKafkaConsumer

from .config import settings
from .db import db

logger = logging.getLogger("profile.consumer")


class ScoreConsumer:
    """Consumes score.events and updates player profiles."""

    def __init__(self) -> None:
        self._consumer: AIOKafkaConsumer | None = None
        self._task: asyncio.Task | None = None

    async def start(self) -> None:
        self._consumer = AIOKafkaConsumer(
            settings.score_topic,
            bootstrap_servers=settings.kafka_brokers,
            group_id=settings.consumer_group,
            enable_auto_commit=True,
            auto_offset_reset="earliest",
            value_deserializer=lambda v: json.loads(v.decode("utf-8")),
        )
        await self._consumer.start()
        self._task = asyncio.create_task(self._run(), name="score-consumer")
        logger.info("Score consumer started on topic %s", settings.score_topic)

    async def _run(self) -> None:
        assert self._consumer is not None
        try:
            async for msg in self._consumer:
                try:
                    await self._handle(msg.value)
                except Exception:  # noqa: BLE001 - never let one bad event kill the loop
                    logger.exception("Failed to process score event: %r", msg.value)
        except asyncio.CancelledError:
            logger.info("Score consumer loop cancelled")
            raise

    async def _handle(self, event: dict) -> None:
        player_id = event["player_id"]
        username = event.get("username", "")
        level = int(event["level"])
        score = int(event.get("score", 0))
        completed = bool(event.get("completed", False))
        await db.apply_score_event(player_id, username, level, score, completed)
        logger.info(
            "Updated profile: player=%s level=%s score=%s completed=%s",
            player_id,
            level,
            score,
            completed,
        )

    async def stop(self) -> None:
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        if self._consumer is not None:
            await self._consumer.stop()
            self._consumer = None
        logger.info("Score consumer stopped")


consumer = ScoreConsumer()
