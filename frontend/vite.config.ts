import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The frontend only ever calls /api/*. In dev, Vite proxies those calls to the
// api-gateway running on localhost:8080. In production, nginx handles the proxy.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
});
