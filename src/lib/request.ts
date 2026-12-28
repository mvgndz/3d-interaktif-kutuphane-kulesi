import "server-only";
import { headers } from "next/headers";
import { getEnv } from "./env";

/** Güvenilen vekil sayısına göre sağdan sayar; istemcinin eklediği sahte X-Forwarded-For değerleri yok sayılır. */
export function clientIpFrom(source: Pick<Headers, "get">): string {
  const chain = (source.get("x-forwarded-for") ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  return chain.at(-getEnv().TRUSTED_PROXY_COUNT) ?? chain[0] ?? "bilinmiyor";
}

export const getClientIp = async () => clientIpFrom(await headers());
