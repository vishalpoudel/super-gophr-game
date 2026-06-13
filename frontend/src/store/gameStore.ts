import { create } from 'zustand';
import * as apiEndpoints from '../api/endpoints';
import type { GameEventType } from '../api/types';
import { getLevel, TOTAL_LEVELS } from '../levels/levels';

export const COIN_POINTS = 100;
export const ENEMY_POINTS = 200;
const STARTING_LIVES = 3;

export type GamePhase = 'menu' | 'playing' | 'levelComplete' | 'won' | 'gameover';

interface GameState {
  phase: GamePhase;
  sessionId: string | null;
  level: number; // current level id (1..3)
  score: number;
  coins: number; // coins collected this run
  lives: number;
  // a key that, when changed, forces the level scene to remount (fresh respawn)
  runKey: number;
  error: string | null;

  startGame: () => Promise<void>;
  collectCoin: () => void;
  stompEnemy: () => void;
  reachGoal: () => Promise<void>;
  die: () => Promise<void>;
  nextLevel: () => Promise<void>;
  backToMenu: () => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: 'menu',
  sessionId: null,
  level: 1,
  score: 0,
  coins: 0,
  lives: STARTING_LIVES,
  runKey: 0,
  error: null,

  startGame: async () => {
    set({ error: null });
    try {
      const session = await apiEndpoints.createSession();
      set({
        phase: 'playing',
        sessionId: session.session_id,
        level: session.level || 1,
        score: 0,
        coins: 0,
        lives: STARTING_LIVES,
        runKey: get().runKey + 1,
      });
      await fireEvent('start', 0);
    } catch {
      set({ error: 'Could not start a game session. Is the backend running?' });
    }
  },

  collectCoin: () => {
    set((s) => ({ score: s.score + COIN_POINTS, coins: s.coins + 1 }));
    void fireEvent('coin', COIN_POINTS);
  },

  stompEnemy: () => {
    set((s) => ({ score: s.score + ENEMY_POINTS }));
    void fireEvent('enemy', ENEMY_POINTS);
  },

  reachGoal: async () => {
    await fireEvent('goal', 0);
    const { level } = get();
    if (level >= TOTAL_LEVELS) {
      set({ phase: 'won' });
    } else {
      set({ phase: 'levelComplete' });
    }
  },

  die: async () => {
    await fireEvent('death', 0);
    const lives = get().lives - 1;
    if (lives <= 0) {
      set({ lives: 0, phase: 'gameover' });
    } else {
      // respawn on the same level: bump runKey to remount the scene.
      set({ lives, runKey: get().runKey + 1 });
    }
  },

  nextLevel: async () => {
    const next = get().level + 1;
    if (next > TOTAL_LEVELS) {
      set({ phase: 'won' });
      return;
    }
    // validate the level exists
    getLevel(next);
    set({ level: next, coins: 0, phase: 'playing', runKey: get().runKey + 1 });
    await fireEvent('start', 0);
  },

  backToMenu: () => {
    set({ phase: 'menu', sessionId: null, level: 1, score: 0, coins: 0, lives: STARTING_LIVES });
  },
}));

// Fire-and-(soft)-forget event to the backend. Local score is the mirror; the
// backend (via Kafka/scoring-service) is the source of truth.
async function fireEvent(type: GameEventType, points: number): Promise<void> {
  const { sessionId, level } = useGameStore.getState();
  if (!sessionId) return;
  try {
    await apiEndpoints.sendEvent({ session_id: sessionId, level, type, points });
  } catch {
    // Non-fatal: keep playing even if telemetry fails.
  }
}
