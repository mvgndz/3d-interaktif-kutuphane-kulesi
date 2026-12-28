import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { parseCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { importBook } from "@/modules/catalog/import";
import { bookImportSchema } from "@/modules/catalog/schemas";
import { storeCover } from "@/modules/media/covers";

/**
 * CSV'den toplu kitap ekler. Biçim: docs/ornek-kitaplar.csv
 *   npm run import:books -- kitaplar.csv [kapak-klasörü]
 * Bütün satırlar önce doğrulanır; hatalı satır varsa hiçbir kitap eklenmez. Aynı ISBN'li kitap atlanır.
 */
async function main() {
  const [file, coverDir] = process.argv.slice(2);
  if (!file) throw new Error("Kullanım: npm run import:books -- kitaplar.csv [kapak-klasörü]");
  const records = parseCsv(await readFile(file, "utf8"));
  if (records.length === 0) throw new Error("Dosyada satır yok.");

  const rows: { line: number; data: z.output<typeof bookImportSchema> }[] = [];
  const problems: string[] = [];
  for (const [index, record] of records.entries()) {
    const parsed = bookImportSchema.safeParse(record);
    if (parsed.success) rows.push({ line: index + 2, data: parsed.data });
    else problems.push(...parsed.error.issues.map((issue) => `Kayıt ${index + 1}, ${issue.path.join(".")}: ${issue.message}`));
  }
  if (problems.length > 0) throw new Error(`${problems.join("\n")}\n\nHiçbir kitap eklenmedi.`);

  let created = 0;
  for (const { data } of rows) {
    const { kapak, ...row } = data;
    let cover;
    if (kapak) {
      if (!coverDir) throw new Error("CSV'de kapak adı var; komuta kapak klasörünü de yazın.");
      cover = await storeCover(new File([new Uint8Array(await readFile(path.join(coverDir, path.basename(kapak))))], kapak));
    }
    if ((await importBook(row, cover)) === "created") created += 1;
  }
  console.log(`${created} kitap eklendi, ${rows.length - created} kitap zaten vardı.`);
  if (created > 0) console.log("Çalışan sitede liste önbelleği en geç birkaç dakikada yenilenir.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof AppError || error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
