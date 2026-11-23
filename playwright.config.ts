import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  use: {
    baseURL: "http://localhost:5180",
    launchOptions: process.env.STUDYFORGE_CHROMIUM
      ? { executablePath: process.env.STUDYFORGE_CHROMIUM }
      : {},
  },
  webServer: {
    command: "npm run dev -- --port 5180 --strictPort --mode test",
    url: "http://localhost:5180",
    reuseExistingServer: false,
  },
});
