import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const src = fileURLToPath(new URL('./src', import.meta.url));
const shared = fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url));
const apiTarget = process.env.VITE_API_TARGET ?? 'http://localhost:3001';
const port = Number(process.env.WEB_PORT ?? 5173);

// BR-QA-02: web unit tests run with Vitest + Testing Library (`npm test -w @leiloes/web`).
// BR-QA-11: the root `npm test` runs api (Jest), web (Vitest) and e2e (Playwright, trace + screenshot on failure) in sequence.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@leiloes\/shared$/, replacement: shared },
      { find: /^@\//, replacement: `${src}/` },
    ],
  },
  server: {
    port,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
      '/socket.io': { target: apiTarget, changeOrigin: true, ws: true },
    },
  },
  preview: { port },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
