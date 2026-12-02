import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  timeout: 60000,
  expect: { timeout: 10000 },
  retries: 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
  ],
  webServer: [
    {
      command: "node node_modules/next/dist/bin/next dev --port 3100",
      env: {
        NEXT_PUBLIC_MOCK_MODE: "true",
        NEXT_PUBLIC_DEMO_VIDEO_URL: "/test-recording.webm",
      },
      url: "http://localhost:3100/login",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
    {
      command: "node node_modules/next/dist/bin/next dev --port 3101",
      env: {
        NEXT_PUBLIC_MOCK_MODE: "false",
        NEXT_DIST_DIR: ".next-integrated",
      },
      url: "http://localhost:3101/login",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
  ],
});
