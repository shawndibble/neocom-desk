import { defineConfig } from '@playwright/test';

const url = `http://localhost:${process.env.SANDBOX_PORT ?? '5173'}/`;
export default defineConfig({
  testDir: '.',
  testMatch: /moons-sandbox\.local\.ts/,
  timeout: 0,
  reporter: 'line',
  use: {
    baseURL: url,
    headless: false,
    viewport: null,
    launchOptions: { args: ['--start-maximized'] },
  },
  webServer: {
    command: `npx vite --port ${new URL(url).port} --strictPort`,
    url,
    cwd: '../..',
    reuseExistingServer: true,
    env: { VITE_FIREBASE_EMULATORS: '1' },
    timeout: 120_000,
  },
});
