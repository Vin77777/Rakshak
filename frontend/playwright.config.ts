import { defineConfig, devices } from "@playwright/test";

const BACKEND_URL = "http://localhost:8000";
const FRONTEND_URL = "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 1,
  workers: 1,
  reporter: "list",
  timeout: 30000,
  use: {
    baseURL: FRONTEND_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "cd ../backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000",
      url: `${BACKEND_URL}/health`,
      reuseExistingServer: true,
      timeout: 30000,
    },
    {
      command: "npm run dev",
      url: FRONTEND_URL,
      reuseExistingServer: true,
      timeout: 30000,
    },
  ],
});
