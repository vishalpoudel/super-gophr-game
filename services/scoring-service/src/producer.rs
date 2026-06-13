//! Kafka producer wrapper around an rdkafka `FutureProducer`.

use std::time::Duration;

use rdkafka::ClientConfig;
use rdkafka::producer::{FutureProducer, FutureRecord};
use serde::Serialize;

use crate::model::{AchievementEvent, ScoreEvent};

pub const SCORE_TOPIC: &str = "score.events";
pub const ACHIEVEMENT_TOPIC: &str = "achievement.events";

#[derive(Clone)]
pub struct EventProducer {
    inner: FutureProducer,
}

impl EventProducer {
    pub fn new(brokers: &str) -> Result<Self, rdkafka::error::KafkaError> {
        let inner: FutureProducer = ClientConfig::new()
            .set("bootstrap.servers", brokers)
            .set("message.timeout.ms", "5000")
            .create()?;
        Ok(Self { inner })
    }

    pub async fn send_score(&self, event: &ScoreEvent) -> Result<(), String> {
        self.send(SCORE_TOPIC, &event.session_id, event).await
    }

    pub async fn send_achievement(&self, event: &AchievementEvent) -> Result<(), String> {
        self.send(ACHIEVEMENT_TOPIC, &event.player_id, event).await
    }

    async fn send<T: Serialize>(&self, topic: &str, key: &str, value: &T) -> Result<(), String> {
        let payload = serde_json::to_vec(value).map_err(|e| format!("serialize: {e}"))?;
        let record = FutureRecord::to(topic).key(key).payload(&payload);

        self.inner
            .send(record, Duration::from_secs(5))
            .await
            .map(|_| ())
            .map_err(|(e, _msg)| format!("kafka produce to {topic}: {e}"))
    }
}
