//! In-memory scoring engine implementing the contract "Scoring rules".
//!
//! NOTE: state is kept entirely in-memory (a `HashMap` behind a `tokio::Mutex`).
//! This means the service is effectively SINGLE-REPLICA: scaling it horizontally
//! would split a session's events across replicas and corrupt accumulation. That
//! is acceptable for this skeleton; a durable/partitioned store would be needed
//! for multi-replica operation.

use std::collections::{HashMap, HashSet};

use chrono::Utc;

use crate::model::{AchievementEvent, GameEvent, ScoreEvent};

/// Default points awarded when a `game.events` message carries `points == 0`.
const DEFAULT_COIN_POINTS: i64 = 100;
const DEFAULT_ENEMY_POINTS: i64 = 200;
const COIN_MASTER_THRESHOLD: u32 = 10;

/// Per-session accumulated state.
#[derive(Debug, Default)]
pub struct SessionState {
    pub score: i64,
    pub coins: u32,
    pub achievements_emitted: HashSet<String>,
}

/// What an applied event produced: zero or one score event, plus any achievements.
#[derive(Debug, Default)]
pub struct Outcome {
    pub score_event: Option<ScoreEvent>,
    pub achievements: Vec<AchievementEvent>,
}

/// The scoring engine: owns all session state.
#[derive(Debug, Default)]
pub struct Engine {
    sessions: HashMap<String, SessionState>,
}

impl Engine {
    pub fn new() -> Self {
        Self::default()
    }

    /// Apply a single inbound game event and return what should be produced.
    pub fn apply(&mut self, event: &GameEvent) -> Outcome {
        let mut outcome = Outcome::default();
        let now = Utc::now().to_rfc3339();

        // `start`/`death`/`goal` should reference an existing session, but we
        // tolerate any ordering by creating state on demand.
        let state = self.sessions.entry(event.session_id.clone()).or_default();

        match event.event_type.as_str() {
            "coin" => {
                let pts = if event.points == 0 {
                    DEFAULT_COIN_POINTS
                } else {
                    event.points
                };
                state.score += pts;
                state.coins += 1;

                if state.coins == 1 {
                    push_achievement(
                        state,
                        &mut outcome,
                        event,
                        "FIRST_COIN",
                        "First Coin",
                        &now,
                    );
                }
                if state.coins >= COIN_MASTER_THRESHOLD {
                    push_achievement(
                        state,
                        &mut outcome,
                        event,
                        "COIN_MASTER",
                        "Coin Master",
                        &now,
                    );
                }
            }
            "enemy" => {
                let pts = if event.points == 0 {
                    DEFAULT_ENEMY_POINTS
                } else {
                    event.points
                };
                state.score += pts;
            }
            "goal" => {
                outcome.score_event = Some(ScoreEvent {
                    player_id: event.player_id.clone(),
                    username: event.username.clone(),
                    session_id: event.session_id.clone(),
                    level: event.level,
                    score: state.score,
                    completed: true,
                    ts: now.clone(),
                });

                let level_code = format!("LEVEL_{}_CLEAR", event.level);
                let level_title = format!("Level {} Clear", event.level);
                push_achievement(state, &mut outcome, event, &level_code, &level_title, &now);

                if event.level == 3 {
                    push_achievement(
                        state,
                        &mut outcome,
                        event,
                        "GAME_COMPLETE",
                        "Game Complete",
                        &now,
                    );
                }
            }
            "death" => {
                outcome.score_event = Some(ScoreEvent {
                    player_id: event.player_id.clone(),
                    username: event.username.clone(),
                    session_id: event.session_id.clone(),
                    level: event.level,
                    score: state.score,
                    completed: false,
                    ts: now.clone(),
                });
            }
            // "start" (and any unknown type) just ensures session state exists.
            _ => {}
        }

        outcome
    }
}

/// Emit an achievement at most once per session.
fn push_achievement(
    state: &mut SessionState,
    outcome: &mut Outcome,
    event: &GameEvent,
    code: &str,
    title: &str,
    ts: &str,
) {
    if state.achievements_emitted.insert(code.to_string()) {
        outcome.achievements.push(AchievementEvent {
            player_id: event.player_id.clone(),
            username: event.username.clone(),
            code: code.to_string(),
            title: title.to_string(),
            ts: ts.to_string(),
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ev(session: &str, t: &str, level: i32, points: i64) -> GameEvent {
        GameEvent {
            event_id: "e".into(),
            session_id: session.into(),
            player_id: "p".into(),
            username: "u".into(),
            level,
            event_type: t.into(),
            points,
            ts: String::new(),
        }
    }

    #[test]
    fn coin_defaults_and_first_coin() {
        let mut e = Engine::new();
        let out = e.apply(&ev("s1", "coin", 1, 0));
        assert_eq!(e.sessions["s1"].score, 100);
        assert_eq!(e.sessions["s1"].coins, 1);
        assert_eq!(out.achievements.len(), 1);
        assert_eq!(out.achievements[0].code, "FIRST_COIN");
        // FIRST_COIN not re-emitted.
        let out2 = e.apply(&ev("s1", "coin", 1, 0));
        assert!(out2.achievements.is_empty());
        assert_eq!(e.sessions["s1"].score, 200);
    }

    #[test]
    fn enemy_default_points() {
        let mut e = Engine::new();
        e.apply(&ev("s1", "enemy", 1, 0));
        assert_eq!(e.sessions["s1"].score, 200);
        e.apply(&ev("s1", "enemy", 1, 50));
        assert_eq!(e.sessions["s1"].score, 250);
    }

    #[test]
    fn coin_master_at_ten() {
        let mut e = Engine::new();
        let mut master_seen = false;
        for _ in 0..10 {
            let out = e.apply(&ev("s1", "coin", 1, 100));
            if out.achievements.iter().any(|a| a.code == "COIN_MASTER") {
                master_seen = true;
            }
        }
        assert!(master_seen);
        assert_eq!(e.sessions["s1"].coins, 10);
    }

    #[test]
    fn goal_emits_score_and_level_clear() {
        let mut e = Engine::new();
        e.apply(&ev("s1", "coin", 1, 100));
        let out = e.apply(&ev("s1", "goal", 1, 0));
        let se = out.score_event.expect("score event");
        assert!(se.completed);
        assert_eq!(se.score, 100);
        assert!(out.achievements.iter().any(|a| a.code == "LEVEL_1_CLEAR"));
        assert!(!out.achievements.iter().any(|a| a.code == "GAME_COMPLETE"));
    }

    #[test]
    fn level3_goal_emits_game_complete() {
        let mut e = Engine::new();
        let out = e.apply(&ev("s1", "goal", 3, 0));
        assert!(out.achievements.iter().any(|a| a.code == "LEVEL_3_CLEAR"));
        assert!(out.achievements.iter().any(|a| a.code == "GAME_COMPLETE"));
    }

    #[test]
    fn death_emits_incomplete_score() {
        let mut e = Engine::new();
        e.apply(&ev("s1", "enemy", 2, 0));
        let out = e.apply(&ev("s1", "death", 2, 0));
        let se = out.score_event.expect("score event");
        assert!(!se.completed);
        assert_eq!(se.score, 200);
    }
}
