import path from "path";
import { fileURLToPath } from "url";
import { defineConfig, devices } from "@playwright/test";

const dirname = path.dirname(fileURLToPath(import.meta.url));

const BACKEND_PORT = 3901;
const FRONTEND_PORT = 5901;
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;
const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: FRONTEND_URL,
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run e2e-server",
      cwd: path.resolve(dirname, ".."),
      url: `${BACKEND_URL}/health`,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { PORT: String(BACKEND_PORT), CORS_ORIGIN: FRONTEND_URL },
    },
    {
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort`,
      cwd: dirname,
      url: FRONTEND_URL,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { VITE_API_BASE_URL: BACKEND_URL },
    },
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
