//! Super Gopher Bros — scoring-service.
//!
//! Consumes `game.events`, maintains in-memory per-session score/coin/achievement
//! state, and produces `score.events` and `achievement.events` per the system
//! contract (`docs/CONTRACT.md`, "Scoring rules").

mod health;
mod model;
mod producer;
mod scoring;

use std::sync::Arc;

use rdkafka::consumer::{Consumer, StreamConsumer};
use rdkafka::message::Message;
use rdkafka::ClientConfig;
use tokio::sync::Mutex;

use crate::model::GameEvent;
use crate::producer::EventProducer;
use crate::scoring::Engine;

const GAME_EVENTS_TOPIC: &str = "game.events";
const CONSUMER_GROUP: &str = "scoring-service";
const HEALTH_PORT: u16 = 8083;

fn env_or(key: &str, default: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| default.to_string())
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let brokers = env_or("KAFKA_BROKERS", "kafka:9092");
    tracing::info!(%brokers, "starting scoring-service");

    let prod = EventProducer::new(&brokers)?;
    let engine = Arc::new(Mutex::new(Engine::new()));

    // Health server runs concurrently with the consume loop.
    let health = tokio::spawn(async move {
        if let Err(e) = health::serve(HEALTH_PORT).await {
            tracing::error!(error = %e, "health server failed");
        }
    });

    let consume = tokio::spawn(consume_loop(brokers, engine, prod));

    // If either task exits, the service is unhealthy; surface and stop.
    tokio::select! {
        r = health => tracing::warn!(?r, "health task ended"),
        r = consume => tracing::warn!(?r, "consume task ended"),
    }

    Ok(())
}

async fn consume_loop(
    brokers: String,
    engine: Arc<Mutex<Engine>>,
    prod: EventProducer,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let consumer: StreamConsumer = ClientConfig::new()
        .set("bootstrap.servers", &brokers)
        .set("group.id", CONSUMER_GROUP)
        .set("enable.auto.commit", "true")
        .set("auto.offset.reset", "earliest")
        .create()?;

    consumer.subscribe(&[GAME_EVENTS_TOPIC])?;
    tracing::info!(topic = GAME_EVENTS_TOPIC, group = CONSUMER_GROUP, "subscribed");

    loop {
        match consumer.recv().await {
            Err(e) => tracing::error!(error = %e, "kafka recv error"),
            Ok(msg) => {
                let Some(payload) = msg.payload() else {
                    tracing::warn!("game.events message had no payload");
                    continue;
                };
                let event: GameEvent = match serde_json::from_slice(payload) {
                    Ok(ev) => ev,
                    Err(e) => {
                        tracing::warn!(error = %e, "failed to deserialize game.events");
                        continue;
                    }
                };

                let outcome = {
                    let mut guard = engine.lock().await;
                    guard.apply(&event)
                };

                if let Some(score) = &outcome.score_event {
                    if let Err(e) = prod.send_score(score).await {
                        tracing::error!(error = %e, "failed to produce score.events");
                    } else {
                        tracing::info!(
                            session_id = %score.session_id,
                            score = score.score,
                            completed = score.completed,
                            "produced score.events"
                        );
                    }
                }
                for ach in &outcome.achievements {
                    if let Err(e) = prod.send_achievement(ach).await {
                        tracing::error!(error = %e, "failed to produce achievement.events");
                    } else {
                        tracing::info!(
                            player_id = %ach.player_id,
                            code = %ach.code,
                            "produced achievement.events"
                        );
                    }
                }
            }
        }
    }
}
