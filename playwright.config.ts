import { defineConfig, devices } from '@playwright/test';

/**
 * E2E con Playwright contra la API real.
 *
 * El servidor arranca con NODE_ENV=test y la base PGlite en memoria: asi
 * existen las mutaciones resetear y sembrar, y nunca se toca la base de
 * Docker. Cada test llama a resetear + sembrar antes de empezar.
 *
 *   npm run test:e2e
 */
const PUERTO = Number(process.env.E2E_PORT || 3100);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    trace: 'retain-on-failure',
  },
  // E2E_CANAL=chrome usa el Chrome instalado en vez de `npx playwright install chromium`
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.E2E_CANAL || undefined } }],
  webServer: {
    command: 'node --import tsx src/server.ts',
    url: `http://localhost:${PUERTO}/api/salud`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NODE_ENV: 'test',
      DB_DRIVER: 'pglite',
      PORT: String(PUERTO),
    },
  },
});
