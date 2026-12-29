import "dotenv/config";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, vi } from "vitest";
import { dropDatabase, recreateDatabase, testDatabaseUrl } from "./database";
import { FAKE_KEYS } from "./fake-services";
import { resetRequest } from "./request";

vi.mock("next/headers", async () => {
  const { cookieStore, requestHeaders } = await import("./request");
  return { cookies: async () => cookieStore, headers: async () => requestHeaders };
});
vi.mock("next/cache", async () => (await import("./request")).cacheMock);

// Geliştiricinin .env dosyasındaki gerçek anahtarlar testlere sızmasın.
for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "GEMINI_API_KEY", "GEMINI_BASE_URL", "ERROR_WEBHOOK_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "VERCEL", "VERCEL_ENV"]) delete process.env[key];
const databaseUrl = testDatabaseUrl(`_${process.pid}_${process.env.VITEST_POOL_ID ?? "0"}`);
Object.assign(process.env, {
  DATABASE_URL: databaseUrl,
  DATABASE_POOL_MAX: "8",
  APP_URL: "http://localhost:3000",
  LOG_LEVEL: process.env.TEST_LOG_LEVEL ?? "error",
  SHIPPING_FEE_KURUS: "5000",
  FREE_SHIPPING_THRESHOLD_KURUS: "50000",
  IYZICO_API_KEY: FAKE_KEYS.apiKey,
  IYZICO_SECRET_KEY: FAKE_KEYS.secretKey,
  IYZICO_BASE_URL: "http://127.0.0.1:9", // Sahte servis açılmadıkça bağlantı reddedilir.
  BANK_NAME: "Test Bankası",
  BANK_ACCOUNT_HOLDER: "Test Kitapçılık",
  BANK_IBAN: "TR330006100519786457841326",
  CRON_SECRET: "test-cron-anahtari-123456789",
  UPLOAD_DIR: path.join(os.tmpdir(), "masterstore-test-uploads"),
});
await recreateDatabase(databaseUrl, testDatabaseUrl());

beforeEach(resetRequest);
afterAll(async () => {
  const { db } = await import("@/lib/db");
  await db.$disconnect();
  await dropDatabase(databaseUrl);
});
