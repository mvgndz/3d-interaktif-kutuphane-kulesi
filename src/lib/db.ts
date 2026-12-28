import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "./env";

function createClient() {
  const env = getEnv();
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // Ham SQL'deki now() ile Prisma'nın UTC yazdığı tarihler aynı saat diliminde karşılaştırılır.
    options: "-c TimeZone=UTC",
  });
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
