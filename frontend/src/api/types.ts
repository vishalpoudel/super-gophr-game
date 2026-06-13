// Shapes mirror docs/CONTRACT.md exactly.

export interface User {
  id: string;
  email: string;
  username: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface MeResponse {
  user: User;
}

export interface GameSession {
  session_id: string;
  level: number;
}

export type GameEventType = 'start' | 'coin' | 'enemy' | 'goal' | 'death';

export interface GameEventPayload {
  session_id: string;
  level: number;
  type: GameEventType;
  points: number;
}

export interface Profile {
  player_id: string;
  username: string;
  total_score: number;
  games_played: number;
  levels_completed: number;
  best_level: number;
}

export interface LeaderboardEntry {
  rank: number;
  player_id: string;
  username: string;
  score: number;
}

export interface Notification {
  code: string;
  title: string;
  ts: string;
  read: boolean;
}
