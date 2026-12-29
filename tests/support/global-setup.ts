import "dotenv/config";
import { execFileSync } from "node:child_process";
import { recreateDatabase, testDatabaseUrl } from "./database";

/**
 * DATABASE_URL_UNPOOLED boşaltılır: .env dosyasındaki doğrudan adres göçleri asıl veritabanına yönlendirirdi.
 * Göçler bir kez şablon veritabanına uygulanır; her test dosyası bu şablonun kopyasında çalışır. */
export default async function setup() {
  const url = testDatabaseUrl();
  await recreateDatabase(url);
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: "" }, stdio: "pipe" });
}
