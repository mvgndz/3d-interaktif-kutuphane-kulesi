import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getEnv, isBlobConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";

/** Yüklenen kapakların durduğu yer. Adlar covers.ts içinde üretilir ve denetlenir. */
type CoverStore = { write: (name: string, data: Buffer) => Promise<void>; read: (name: string) => Promise<Buffer | null> };

const uploadRoot = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), getEnv().UPLOAD_DIR, "covers");

const disk: CoverStore = {
  async write(name, data) {
    await mkdir(uploadRoot(), { recursive: true });
    await writeFile(path.join(uploadRoot(), name), data, { flag: "wx" });
  },
  read: (name) =>
    readFile(path.join(uploadRoot(), name)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    }),
};

type Access = "public" | "private";
/** Deponun türü (herkese açık veya özel) kurulurken seçilir ve sorulamaz; tutan tür hatırlanır. */
let knownAccess: Access | undefined;
const candidates = (): Access[] => (knownAccess ? [knownAccess] : ["public", "private"]);

/**
 * Vercel Blob. Dosyalar yine /media/covers adresinden sunulur: içerik güvenliği politikası değişmez
 * ve 3D kule kapakları aynı kaynaktan doku olarak yükleyebilir.
 */
const blob: CoverStore = {
  async write(name, data) {
    const { put } = await import("@vercel/blob");
    let failure: unknown;
    for (const access of candidates()) {
      try {
        await put(`covers/${name}`, data, { access, contentType: "image/webp", addRandomSuffix: false });
        knownAccess = access;
        return;
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  },
  async read(name) {
    const { get } = await import("@vercel/blob");
    for (const access of candidates()) {
      const found = await get(`covers/${name}`, { access });
      if (!found?.stream) continue;
      knownAccess = access;
      return Buffer.from(await new Response(found.stream).arrayBuffer());
    }
    return null;
  },
};

/** Vercel'de disk kalıcı değildir; depo bağlanmadan kapak kabul etmek veriyi sessizce kaybettirirdi. */
const unavailable: CoverStore = {
  write: async () => {
    throw new AppError("NOT_CONFIGURED", "Kapak yüklemek için Vercel projesine bir Blob deposu bağlayın.", { field: "cover" });
  },
  read: async () => null,
};

export const coverStore = (): CoverStore => (isBlobConfigured() ? blob : process.env.VERCEL ? unavailable : disk);

/** Yalnızca testler için. */
export function resetCoverStore() {
  knownAccess = undefined;
}
