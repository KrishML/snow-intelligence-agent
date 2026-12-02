import { defineConfig, devices } from "@playwright/test";

// Point E2E_BASE_URL at a deployed build (e.g. the Caddy container) to test it as shipped.
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  use: { baseURL: external ?? "http://localhost:4173" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: external
    ? undefined
    : {
        // The production build, as shipped: the dev server re-optimises dependencies on reload,
        // which makes WebKit runs flaky.
        command: "npm run build && npx vite preview --port 4173 --strictPort",
        url: "http://localhost:4173",
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
