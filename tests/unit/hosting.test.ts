import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPublicSite, resolveAppUrl } from "@/lib/app-url";
import { isPooledUrl } from "@/lib/db";
import { getEnv, isBlobConfigured, resetEnvCache } from "@/lib/env";
import { coverStore, resetCoverStore } from "@/modules/media/cover-store";
import { readCover } from "@/modules/media/covers";
import { planBuild } from "../../scripts/vercel-build";

const NAME = "0f8fad5b-d9cb-469f-a165-70867728950e.webp";

const blob = vi.hoisted(() => ({ type: "private" as "public" | "private", files: new Map<string, Buffer>(), calls: [] as string[] }));
vi.mock("@vercel/blob", () => ({
  put: async (name: string, data: Buffer, { access }: { access: string }) => {
    blob.calls.push(`put ${access}`);
    if (access !== blob.type) throw new Error(`Cannot use ${access} access on a ${blob.type} store`);
    blob.files.set(name, data);
  },
  get: async (name: string, { access }: { access: string }) => {
    blob.calls.push(`get ${access}`);
    const data = access === blob.type ? blob.files.get(name) : undefined;
    return data ? { statusCode: 200, stream: new Response(new Uint8Array(data)).body } : null;
  },
}));

beforeEach(() => {
  resetEnvCache();
  resetCoverStore();
  blob.files.clear();
  blob.calls.length = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
});

describe("site adresi", () => {
  const production = { VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "kitap.vercel.app", VERCEL_URL: "kitap-abc.vercel.app" };

  it("yazılmışsa APP_URL, yoksa Vercel'in bildirdiği adres, o da yoksa yerel adres", () => {
    expect(resolveAppUrl({ ...production, APP_URL: "https://masterstore.cc" })).toBe("https://masterstore.cc");
    expect(resolveAppUrl({ ...production, APP_URL: "" })).toBe("https://kitap.vercel.app");
    expect(resolveAppUrl({ ...production, VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "kitap-git-dal.vercel.app" })).toBe("https://kitap-git-dal.vercel.app");
    expect(resolveAppUrl({ ...production, VERCEL_ENV: "preview" })).toBe("https://kitap-abc.vercel.app");
    expect(resolveAppUrl({})).toBe("http://localhost:3000");
  });

  it("arama motorlarına yalnızca bildirilen gerçek alan adı açılır", () => {
    expect(isPublicSite({ APP_URL: "https://masterstore.cc" })).toBe(true);
    expect(isPublicSite({ ...production, APP_URL: "https://masterstore.cc" })).toBe(true);
    expect(isPublicSite(production)).toBe(false);
    expect(isPublicSite({ APP_URL: "https://masterstore.cc", VERCEL_ENV: "preview" })).toBe(false);
    expect(isPublicSite({ APP_URL: "http://localhost:3000" })).toBe(false);
  });

  it("ayarlar Vercel adresini de doğrular", () => {
    for (const [key, value] of Object.entries({ ...production, APP_URL: "" })) vi.stubEnv(key, value);
    expect(getEnv().APP_URL).toBe("https://kitap.vercel.app");
  });
});

it("havuzlu veritabanı adresi tanınır", () => {
  expect(isPooledUrl("postgresql://u:p@ep-soguk-gol-a1b2-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require")).toBe(true);
  expect(isPooledUrl("postgresql://u:p@ep-soguk-gol-a1b2.eu-central-1.aws.neon.tech/neondb")).toBe(false);
  expect(isPooledUrl("postgresql://u:a-pooler.b@localhost:5432/magaza")).toBe(false);
});

describe("Vercel derleme planı", () => {
  it("üretimde önce derler, sonra göç uygular; örnek katalog yalnızca istenirse yüklenir", () => {
    const env = { VERCEL_ENV: "production", DATABASE_URL: "postgres://x" };
    expect(planBuild(env).commands).toEqual(["next build", "prisma migrate deploy"]);
    expect(planBuild({ ...env, SEED_SAMPLE_CATALOG: "true" }).commands.at(-1)).toBe("prisma db seed");
  });
  it("önizleme canlı veritabanına dokunmaz; veritabanı eksikse anlaşılır biçimde durur", () => {
    expect(planBuild({ VERCEL_ENV: "preview", DATABASE_URL: "postgres://x", SEED_SAMPLE_CATALOG: "true" }).commands).toEqual(["next build"]);
    expect(planBuild({ VERCEL_ENV: "production" })).toMatchObject({ commands: [], error: expect.stringContaining("Neon") });
  });
});

describe("kapak deposu", () => {
  it.each(["BLOB_STORE_ID", "BLOB_READ_WRITE_TOKEN"])("%s bağlıysa Blob kullanılır; deponun türü bir kez bulunur ve hatırlanır", async (key) => {
    for (const type of ["private", "public"] as const) {
      vi.stubEnv(key, "deneme");
      resetEnvCache();
      resetCoverStore();
      blob.type = type;
      blob.calls.length = 0;
      expect(isBlobConfigured()).toBe(true);
      await coverStore().write(NAME, Buffer.from("kapak"));
      expect(await readCover(NAME)).toEqual(Buffer.from("kapak"));
      expect(await readCover(NAME.replace("0f", "1f"))).toBeNull();
      expect(blob.calls).toEqual(type === "private" ? ["put public", "put private", "get private", "get private"] : ["put public", "get public", "get public"]);
    }
  });
  it("Vercel'de depo yokken kapak sessizce kaybolmaz, açıklamayla reddedilir", async () => {
    vi.stubEnv("VERCEL", "1");
    await expect(coverStore().write(NAME, Buffer.from("x"))).rejects.toMatchObject({ code: "NOT_CONFIGURED", field: "cover" });
    expect(await readCover(NAME)).toBeNull();
  });
});
