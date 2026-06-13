//! Event schemas, matching `docs/CONTRACT.md` exactly.

use serde::{Deserialize, Serialize};

/// Inbound event from the `game.events` topic.
///
/// ```json
/// { "event_id": "uuid", "session_id": "uuid", "player_id": "uuid", "username": "str",
///   "level": 1, "type": "start|coin|enemy|goal|death", "points": 0, "ts": "rfc3339" }
/// ```
#[derive(Debug, Clone, Deserialize)]
pub struct GameEvent {
    pub event_id: String,
    pub session_id: String,
    pub player_id: String,
    #[serde(default)]
    pub username: String,
    pub level: i32,
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(default)]
    pub points: i64,
    #[serde(default)]
    pub ts: String,
}

/// Outbound event for the `score.events` topic.
///
/// ```json
/// { "player_id": "uuid", "username": "str", "session_id": "uuid", "level": 1,
///   "score": 0, "completed": false, "ts": "rfc3339" }
/// ```
#[derive(Debug, Clone, Serialize)]
pub struct ScoreEvent {
    pub player_id: String,
    pub username: String,
    pub session_id: String,
    pub level: i32,
    pub score: i64,
    pub completed: bool,
    pub ts: String,
}

/// Outbound event for the `achievement.events` topic.
///
/// ```json
/// { "player_id": "uuid", "username": "str", "code": "str", "title": "str", "ts": "rfc3339" }
/// ```
#[derive(Debug, Clone, Serialize)]
pub struct AchievementEvent {
    pub player_id: String,
    pub username: String,
    pub code: String,
    pub title: String,
    pub ts: String,
}
