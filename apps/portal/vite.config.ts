import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// In development the browser talks only to this dev server, and /api is
// forwarded to the Nest API (http://localhost:3000). The portal then looks
// same-origin to the browser, so the session cookie and the API's CSRF check
// work without extra settings. In production the portal calls the API on its
// own subdomain through VITE_API_URL (D30, Q31), and the API's CORS_ORIGINS
// must list the portal's origin.
export default defineConfig({
  // Tailwind CSS v4 through its Vite plugin (D57). Source, read 2026-12-09:
  // https://tailwindcss.com/docs/installation/using-vite
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
        // Pass the live pop-up's WebSocket (/api/live) through as well (N2).
        // https://vite.dev/config/server-options#server-proxy
        ws: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
});
