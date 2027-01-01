import { defineConfig, devices } from "@playwright/test";

export const E2E_URL = "http://localhost:3100";

/** Üretim derlemesine karşı çalışır: önce `npm run build`. Sunucu, veritabanı ve sahte servisler otomatik açılır. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: "75%",
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: E2E_URL, locale: "tr-TR", timezoneId: "Europe/Istanbul", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "masaustu", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
    { name: "telefon", use: { ...devices["Pixel 7"] }, testMatch: /(vitrin|satin-alma|kule|kule-ici|kule-gezinti|kule-kesit|kule-kitaplar)\.spec\.ts/ },
  ],
  webServer: {
    command: "npx tsx --conditions=react-server tests/support/e2e-server.ts",
    url: `${E2E_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    stdout: "ignore",
    stderr: "pipe",
  },
});
