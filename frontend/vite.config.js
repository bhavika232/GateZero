import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser only ever talks to the Vite dev server. Requests to /api/* are forwarded to the
// gateway on port 8000, so the backend needs no CORS configuration during development.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});
