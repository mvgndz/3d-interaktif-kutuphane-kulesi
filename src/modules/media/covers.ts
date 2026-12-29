import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { AppError } from "@/lib/errors";
import type { CoverData } from "@/modules/catalog/service";
import { coverStore } from "./cover-store";
import { MAX_COVER_BYTES, MAX_COVER_LABEL } from "./limits";

const FILE_NAME = /^[0-9a-f-]{36}\.webp$/;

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
  if (file.size > MAX_COVER_BYTES) throw fail(`Kapak en fazla ${MAX_COVER_LABEL} olabilir.`);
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
  await coverStore().write(name, output);
  return { coverImage: `/media/covers/${name}`, coverColor };
}

/** Ad deseni sabit olduğundan dizin dışına çıkılamaz. */
export async function readCover(name: string): Promise<Buffer | null> {
  if (!FILE_NAME.test(name)) return null;
  return coverStore().read(name);
}
