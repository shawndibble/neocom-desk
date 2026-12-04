import { defineConfig } from '@playwright/test';
import { APP_URL, VITE_PORT } from './kit/appUrl';
export default defineConfig({
  testDir: '.',
  testMatch: /\.video\.ts$/,
  timeout: 0,
  reporter: 'line',
  use: {
    baseURL: APP_URL,
    headless: true,
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1.5,
    colorScheme: 'dark',
    actionTimeout: 15_000,
    launchOptions: process.env.VIDEO_CHROMIUM
      ? { executablePath: process.env.VIDEO_CHROMIUM }
      : undefined,
  },
  webServer: {
    command: `npx vite --port ${VITE_PORT} --strictPort`,
    url: APP_URL,
    cwd: '../../..',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
