import { Client } from "pg";

/** Testler yalnızca adı "_test" ile biten veya bu ekten türeyen veritabanlarına dokunur. */
export function testDatabaseUrl(suffix = ""): string {
  const source = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!source) throw new Error("DATABASE_URL veya TEST_DATABASE_URL tanımlayın.");
  const url = new URL(source);
  const name = url.pathname.slice(1).replace(/_test(_\w+)?$/, "");
  url.pathname = `/${name}_test${suffix}`;
  return url.toString();
}

async function withMaintenanceConnection(run: (client: Client) => Promise<unknown>) {
  const url = new URL(testDatabaseUrl());
  url.pathname = "/postgres";
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
}

const nameOf = (url: string) => new URL(url).pathname.slice(1);

/** Veritabanını silip boş veya şablondan yeniden kurar. */
export async function recreateDatabase(url: string, templateUrl?: string): Promise<void> {
  const name = nameOf(url);
  if (!/_test(_\w+)?$/.test(name)) throw new Error(`Test veritabanı değil: ${name}`);
  await withMaintenanceConnection(async (client) => {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"${templateUrl ? ` TEMPLATE "${nameOf(templateUrl)}"` : ""}`);
  });
}

export const dropDatabase = (url: string) =>
  withMaintenanceConnection((client) => client.query(`DROP DATABASE IF EXISTS "${nameOf(url)}" WITH (FORCE)`));
