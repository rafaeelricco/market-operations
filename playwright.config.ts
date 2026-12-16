import { defineConfig } from "@playwright/test";

const server = process.env.PLAYWRIGHT_PRODUCTION === "1" ? "start" : "dev";
const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL, trace: "retain-on-failure" },
  webServer: {
    command: `pnpm exec next ${server} --hostname 127.0.0.1 --port 3100`,
    url: baseURL,
  },
});
