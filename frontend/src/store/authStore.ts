import { create } from 'zustand';
import { getToken, setToken } from '../api/client';
import * as apiEndpoints from '../api/endpoints';
import type { User } from '../api/types';

interface AuthState {
  user: User | null;
  loading: boolean; // true while restoring session on boot
  error: string | null;
  restore: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  error: null,

  restore: async () => {
    const token = getToken();
    if (!token) {
      set({ loading: false });
      return;
    }
    try {
      const { user } = await apiEndpoints.me();
      set({ user, loading: false });
    } catch {
      setToken(null);
      set({ user: null, loading: false });
    }
  },

  login: async (email, password) => {
    set({ error: null });
    try {
      const res = await apiEndpoints.login(email, password);
      setToken(res.token);
      set({ user: res.user });
    } catch (err) {
      set({ error: extractError(err, 'Login failed') });
      throw err;
    }
  },

  register: async (email, username, password) => {
    set({ error: null });
    try {
      const res = await apiEndpoints.register(email, username, password);
      setToken(res.token);
      set({ user: res.user });
    } catch (err) {
      set({ error: extractError(err, 'Registration failed') });
      throw err;
    }
  },

  logout: () => {
    setToken(null);
    set({ user: null });
  },

  clearError: () => set({ error: null }),
}));

function extractError(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const resp = (err as { response?: { data?: { error?: string; message?: string } } }).response;
    return resp?.data?.error ?? resp?.data?.message ?? fallback;
  }
  return fallback;
}
