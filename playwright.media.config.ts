import { defineConfig } from '@playwright/test';

// Not part of the gate: `npm run media` captures the game in Reddit's inline frame and lays the
// shots out as the Devpost thumbnail and gallery (docs/media/*.png, 1500x1000).
const port = Number(process.env.E2E_PORT ?? 4331);

export default defineConfig({
  testDir: 'tools/media',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `node tests/e2e/serve.mjs`,
    port,
    reuseExistingServer: false,
    env: { E2E_PORT: String(port) },
  },
});
