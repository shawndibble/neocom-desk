import { defineConfig } from '@playwright/test';
const PORT = process.env.VIDEO_VITE_PORT ?? '5173';
export default defineConfig({
  testDir: '.',
  testMatch: /\.video\.ts$/,
  timeout: 0,
  reporter: 'line',
  use: {
    baseURL: `http://localhost:${PORT}/`,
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
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    cwd: '../../..',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
