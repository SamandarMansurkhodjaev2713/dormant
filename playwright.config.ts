import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 5308);
// the scene needs a real graphics card, a software one takes seconds per frame
const metal = {
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
};

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}/`, trace: 'off', video: 'off', locale: 'en-GB' },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...(process.env.CI ? {} : metal) } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], ...(process.env.CI ? {} : metal) },
    },
  ],
});
