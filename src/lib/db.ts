import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolConfig } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "./env";

/** Neon gibi sağlayıcıların havuz adresi (…-pooler…) bağlantı açılırken oturum ayarı kabul etmeyebilir. */
export const isPooledUrl = (url: string) => /@[^/@]*-pooler\./.test(url);

function createAdapter() {
  const env = getEnv();
  const config: PoolConfig = {
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // Ham SQL'deki now() ile Prisma'nın UTC yazdığı tarihler aynı saat diliminde karşılaştırılır.
    // Havuz adresinde aynı güvenceyi veritabanının kendi ayarı verir (bkz. utc_timezone göçü).
    options: isPooledUrl(env.DATABASE_URL) ? undefined : "-c TimeZone=UTC",
  };
  if (!process.env.VERCEL) return new PrismaPg(config);
  // İşlev uykuya geçmeden boştaki bağlantılar kapanır; uyanınca kopmuş bağlantıya sorgu gitmez.
  // Uyuyan sunucusuz veritabanının açılması da birkaç saniye sürebilir.
  const pool = new Pool({ ...config, connectionTimeoutMillis: 15_000, idleTimeoutMillis: 5_000 });
  attachDatabasePool(pool);
  return new PrismaPg(pool, { disposeExternalPool: true });
}

function createClient() {
  const adapter = createAdapter();
  return new PrismaClient({ adapter, transactionOptions: { maxWait: 5_000, timeout: 15_000 } });
}

const globalStore = globalThis as unknown as { prisma?: PrismaClient };

/** İstemci ilk erişimde kurulur; böylece `next build` veritabanı istemez. */
export const db = new Proxy({} as PrismaClient, {
  get(_target, property) {
    globalStore.prisma ??= createClient();
    const value = Reflect.get(globalStore.prisma, property, globalStore.prisma);
    return typeof value === "function" ? value.bind(globalStore.prisma) : value;
  },
});

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
export type DbClient = PrismaClient | Tx;
