import axios from 'axios';

export const TOKEN_KEY = 'sgb_token';

// All requests go through the api-gateway under /api/* (proxied in dev, nginx in prod).
export const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Restore any persisted token onto the default header at module load.
const persisted = localStorage.getItem(TOKEN_KEY);
if (persisted) {
  api.defaults.headers.common['Authorization'] = `Bearer ${persisted}`;
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    localStorage.removeItem(TOKEN_KEY);
    delete api.defaults.headers.common['Authorization'];
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
