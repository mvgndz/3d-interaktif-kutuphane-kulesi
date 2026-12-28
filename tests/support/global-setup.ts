import "dotenv/config";
import { execFileSync } from "node:child_process";
import { recreateDatabase, testDatabaseUrl } from "./database";

/** Göçler bir kez şablon veritabanına uygulanır; her test dosyası bu şablonun kopyasında çalışır. */
export default async function setup() {
  const url = testDatabaseUrl();
  await recreateDatabase(url);
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
