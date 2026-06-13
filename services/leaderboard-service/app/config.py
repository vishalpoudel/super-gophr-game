"""Configuration loaded from environment variables."""
from __future__ import annotations

import os


class Settings:
    """Runtime settings read from the environment."""

    def __init__(self) -> None:
        self.kafka_brokers: str = os.getenv("KAFKA_BROKERS", "kafka:9092")
        # leaderboard-service uses the leaderboarddb database.
        self.database_url: str = os.getenv(
            "DATABASE_URL",
            "postgres://postgres:postgres@postgres:5432/leaderboarddb?sslmode=disable",
        )
        self.score_topic: str = os.getenv("SCORE_TOPIC", "score.events")
        self.consumer_group: str = os.getenv("CONSUMER_GROUP", "leaderboard-service")
        self.host: str = os.getenv("HOST", "0.0.0.0")
        self.port: int = int(os.getenv("PORT", "8001"))


settings = Settings()
