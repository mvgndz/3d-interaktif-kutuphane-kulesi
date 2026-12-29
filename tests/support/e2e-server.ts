import "dotenv/config";
import { execFileSync, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { recreateDatabase, testDatabaseUrl } from "./database";
import { ADMIN } from "./e2e-account";
import { FAKE_KEYS, startFakeGemini, startFakeIyzico } from "./fake-services";



/** Uçtan uca testlerin sunucusu: temiz veritabanı, örnek katalog, sahte iyzico/Gemini ve üretim derlemesi. */
async function main() {
  const [iyzico, gemini] = await Promise.all([startFakeIyzico(4611), startFakeGemini(4612)]);
  const DATABASE_URL = testDatabaseUrl("_e2e");
  const env: NodeJS.ProcessEnv = {
    ...process.env, DATABASE_URL, DATABASE_URL_UNPOOLED: "", BLOB_READ_WRITE_TOKEN: "", BLOB_STORE_ID: "", NODE_ENV: "production", APP_URL: "http://localhost:3100", LOG_LEVEL: "warn", SEED_SAMPLE_CATALOG: "true",
    IYZICO_API_KEY: FAKE_KEYS.apiKey, IYZICO_SECRET_KEY: FAKE_KEYS.secretKey, IYZICO_BASE_URL: iyzico.url,
    GEMINI_API_KEY: "e2e-anahtari", GEMINI_BASE_URL: gemini.url,
    BANK_NAME: "Test Bankası", BANK_ACCOUNT_HOLDER: "Test Kitapçılık", BANK_IBAN: "TR330006100519786457841326",
    SMTP_HOST: "", SMTP_USER: "", SMTP_PASSWORD: "", ERROR_WEBHOOK_URL: "", UPLOAD_DIR: path.join(os.tmpdir(), "masterstore-e2e-uploads"), ADMIN_PASSWORD: ADMIN.password,
  };
  await recreateDatabase(DATABASE_URL);
  const run = (...args: string[]) => execFileSync("npx", args, { env, stdio: ["ignore", "ignore", "inherit"] });
  run("prisma", "migrate", "deploy");
  run("prisma", "db", "seed");
  run("tsx", "--conditions=react-server", "scripts/create-admin.ts", ADMIN.email, "Deniz", "Arı");

  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3100"], { env, stdio: "inherit" });
  server.on("exit", (code) => process.exit(code ?? 0));
  for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => server.kill(signal));
}

void main();
