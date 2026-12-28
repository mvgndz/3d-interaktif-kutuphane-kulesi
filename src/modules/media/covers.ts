import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import type { CoverData } from "@/modules/catalog/service";

const MAX_BYTES = 5 * 1024 * 1024;
const FILE_NAME = /^[0-9a-f-]{36}\.webp$/;

const uploadRoot = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), getEnv().UPLOAD_DIR, "covers");

/** Beyaz yazıyla okunur kalması için baskın rengi koyulaştırır. */
function toSpineColor({ r, g, b }: { r: number; g: number; b: number }): string {
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const factor = luminance > 0.38 ? 0.38 / luminance : 1;
  return `#${[r, g, b].map((channel) => Math.round(channel * factor).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Yüklenen kapağı doğrular ve WebP olarak yeniden kodlar. Yeniden kodlama, dosyaya gizlenmiş
 * içeriği ve EXIF bilgisini atar; tür denetimi uzantıya değil gerçek içeriğe dayanır.
 */
export async function storeCover(file: File): Promise<CoverData> {
  const fail = (message: string, cause?: unknown) => new AppError("VALIDATION", message, { field: "cover", cause });
  if (file.size > MAX_BYTES) throw fail("Kapak en fazla 5 MB olabilir.");
  const input = Buffer.from(await file.arrayBuffer());
  let output: Buffer;
  let coverColor: string;
  try {
    const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
    const { format, width, height } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) throw fail("Kapak JPEG, PNG veya WebP olmalı.");
    if (width < 300 || height < 450) throw fail("Kapak en az 300×450 piksel olmalı.");
    if (height / width < 1.2 || height / width > 1.8) throw fail("Kapak dikey kitap oranında olmalı (yaklaşık 2:3).");
    const { dominant } = await image.stats();
    coverColor = toSpineColor(dominant);
    output = await image.rotate().resize({ width: 1000, height: 1500, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw fail("Kapak okunamadı. Dosya bozuk olabilir.", error);
  }
  const name = `${randomUUID()}.webp`;
  await mkdir(uploadRoot(), { recursive: true });
  await writeFile(path.join(uploadRoot(), name), output, { flag: "wx" });
  return { coverImage: `/media/covers/${name}`, coverColor };
}

/** Ad deseni sabit olduğundan dizin dışına çıkılamaz. */
export async function readCover(name: string): Promise<Buffer | null> {
  if (!FILE_NAME.test(name)) return null;
  return readFile(path.join(uploadRoot(), name)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
}
