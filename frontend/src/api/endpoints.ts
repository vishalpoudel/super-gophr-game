import { api } from './client';
import type {
  AuthResponse,
  GameEventPayload,
  GameSession,
  LeaderboardEntry,
  MeResponse,
  Notification,
  Profile,
} from './types';

// --- auth-service (public) ---
export async function register(
  email: string,
  username: string,
  password: string,
): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/register', {
    email,
    username,
    password,
  });
  return data;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', { email, password });
  return data;
}

export async function me(): Promise<MeResponse> {
  const { data } = await api.get<MeResponse>('/auth/me');
  return data;
}

// --- game-session-service (protected) ---
export async function createSession(): Promise<GameSession> {
  const { data } = await api.post<GameSession>('/game/session');
  return data;
}

export async function sendEvent(payload: GameEventPayload): Promise<void> {
  await api.post('/game/event', payload);
}

// --- leaderboard-service (public read) ---
export async function getLeaderboard(
  level: 'all' | 1 | 2 | 3 = 'all',
  limit = 20,
): Promise<LeaderboardEntry[]> {
  const { data } = await api.get<LeaderboardEntry[]>('/leaderboard', {
    params: { level, limit },
  });
  return data;
}

// --- profile-service (protected) ---
export async function getProfile(): Promise<Profile> {
  const { data } = await api.get<Profile>('/profile/me');
  return data;
}

// --- notification-service (protected) ---
export async function getNotifications(): Promise<Notification[]> {
  const { data } = await api.get<Notification[]>('/notifications');
  return data;
}
