import "server-only";
import { db, type DbClient, type Tx } from "@/lib/db";
import { AppError, isDbError } from "@/lib/errors";
import { foldTurkish, slugify } from "@/lib/text";
import type { InventoryReason } from "@/generated/prisma/enums";
import type { z } from "zod";
import type { authorSchema, BookInput, categorySchema, publisherSchema } from "./schemas";

type SluggedModel = "book" | "author" | "publisher" | "category";

/** Aynı adda ikinci kayıt "-2", "-3" ekini alır. */
async function uniqueSlug(client: DbClient, model: SluggedModel, name: string, ownId?: string): Promise<string> {
  const base = slugify(name) || "kayit";
  const where = { slug: { startsWith: base }, ...(ownId ? { id: { not: ownId } } : {}) };
  const select = { slug: true } as const;
  const rows: { slug: string }[] =
    model === "book" ? await client.book.findMany({ where, select })
    : model === "author" ? await client.author.findMany({ where, select })
    : model === "publisher" ? await client.publisher.findMany({ where, select })
    : await client.category.findMany({ where, select });
  const taken = new Set(rows.map((row) => row.slug));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

/** Kitabın arama metnini ilişkili kayıtlardan yeniden üretir. */
export async function refreshSearchText(client: DbClient, where: { bookIds?: string[]; authorId?: string; publisherId?: string; categoryId?: string }) {
  const books = await client.book.findMany({
    where: {
      ...(where.bookIds ? { id: { in: where.bookIds } } : {}),
      ...(where.authorId ? { authors: { some: { authorId: where.authorId } } } : {}),
      ...(where.publisherId ? { publisherId: where.publisherId } : {}),
      ...(where.categoryId ? { categories: { some: { OR: [{ categoryId: where.categoryId }, { category: { parentId: where.categoryId } }] } } } : {}),
    },
    include: { authors: { include: { author: true }, orderBy: { position: "asc" } }, publisher: true, categories: { include: { category: { include: { parent: true } } } } },
  });
  for (const book of books) {
    const categories = book.categories.flatMap(({ category }) => [category.name, category.parent?.name ?? ""]);
    const parts = [book.title, book.subtitle, ...book.authors.map(({ author }) => author.name), book.publisher.name, ...new Set(categories), book.translator, book.isbn];
    await client.book.update({ where: { id: book.id }, data: { searchText: foldTurkish(parts.filter(Boolean).join(" ")) } });
  }
}

function translateWriteError(error: unknown): never {
  if (isDbError(error, "P2002")) {
    // İhlal edilen alan adı sürücüye göre farklı yerde gelir; ham metinde aranır.
    const detail = JSON.stringify((error as { meta?: unknown }).meta ?? {}) + String((error as Error).message);
    if (/isbn/i.test(detail)) throw new AppError("CONFLICT", "Bu ISBN ile kayıtlı bir kitap var.", { field: "isbn" });
    throw new AppError("CONFLICT", "Bu ad ile bir kayıt zaten var.", { field: "name" });
  }
  if (isDbError(error, "P2003")) throw new AppError("VALIDATION", "Seçilen yazar, yayınevi veya kategori artık yok. Sayfayı yenileyin.");
  throw error;
}

export type CoverData = { coverImage: string; coverColor: string };

export async function saveBook(input: BookInput, options: { bookId?: string; cover?: CoverData | null; initialStock?: number; actorId?: string } = {}) {
  const { authorIds, categoryIds, ...fields } = input;
  const relations = {
    authors: { create: authorIds.map((authorId, position) => ({ authorId, position })) },
    categories: { create: categoryIds.map((categoryId, index) => ({ categoryId, isPrimary: index === 0 })) },
  };
  try {
    return await db.$transaction(async (tx) => {
      const slug = options.bookId
        ? undefined // Yayındaki adres değişmez; arama motoru bağlantıları kırılmaz.
        : await uniqueSlug(tx, "book", input.title);
      const cover = options.cover ?? {};
      let bookId = options.bookId;
      if (bookId) {
        await tx.bookAuthor.deleteMany({ where: { bookId } });
        await tx.bookCategory.deleteMany({ where: { bookId } });
        await tx.book.update({ where: { id: bookId }, data: { ...fields, ...cover, ...relations } });
      } else {
        const book = await tx.book.create({ data: { ...fields, ...cover, slug: slug!, ...relations, inventory: { create: {} } } });
        bookId = book.id;
        if (options.initialStock) await changeStock(tx, { bookId, delta: options.initialStock, reason: "INITIAL", actorId: options.actorId });
      }
      await refreshSearchText(tx, { bookIds: [bookId] });
      return tx.book.findUniqueOrThrow({ where: { id: bookId } });
    });
  } catch (error) {
    if (isDbError(error, "P2025")) throw new AppError("NOT_FOUND", "Kitap bulunamadı.");
    translateWriteError(error);
  }
}

/** Siparişi olan kitap silinmez, satıştan kaldırılır; sipariş geçmişi ve raporlar korunur. */
export async function deleteBook(bookId: string): Promise<"deleted" | "archived"> {
  const orders = await db.orderItem.count({ where: { bookId } });
  if (orders > 0) {
    await db.book.update({ where: { id: bookId }, data: { isActive: false, isFeatured: false } });
    return "archived";
  }
  await db.book.deleteMany({ where: { id: bookId } });
  return "deleted";
}

export type StockChange = { bookId: string; delta: number; reason: InventoryReason; orderId?: string; actorId?: string; note?: string | null };

/**
 * Stoğu tek SQL ifadesiyle değiştirir ve hareketi deftere yazar.
 * `quantity + delta >= 0` koşulu sayesinde eşzamanlı siparişlerde stok eksiye düşmez.
 */
export async function changeStock(tx: Tx, change: StockChange): Promise<void> {
  if (change.delta === 0) return;
  const updated = await tx.$executeRaw`
    UPDATE "Inventory" SET "quantity" = "quantity" + ${change.delta}, "updatedAt" = now()
    WHERE "bookId" = ${change.bookId} AND "quantity" + ${change.delta} >= 0`;
  if (updated !== 1) throw new AppError("OUT_OF_STOCK", "Yeterli stok yok.");
  await tx.inventoryMovement.create({ data: { ...change, note: change.note ?? null } });
}

export async function adjustInventory(bookId: string, input: { mode: "add" | "set"; amount: number; lowStockThreshold: number; note: string | null }, actorId: string) {
  await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ quantity: number }[]>`SELECT "quantity" FROM "Inventory" WHERE "bookId" = ${bookId} FOR UPDATE`;
    const current = rows[0];
    if (!current) throw new AppError("NOT_FOUND", "Stok kaydı bulunamadı.");
    if (input.mode === "set" && input.amount < 0) throw new AppError("VALIDATION", "Stok eksi olamaz.", { field: "amount" });
    const delta = input.mode === "set" ? input.amount - current.quantity : input.amount;
    if (current.quantity + delta < 0) throw new AppError("VALIDATION", `Stokta ${current.quantity} adet var; daha fazlası düşülemez.`, { field: "amount" });
    await changeStock(tx, { bookId, delta, reason: input.mode === "add" && delta > 0 ? "RESTOCK" : "CORRECTION", actorId, note: input.note });
    await tx.inventory.update({ where: { bookId }, data: { lowStockThreshold: input.lowStockThreshold } });
  });
}

export async function saveAuthor(input: z.output<typeof authorSchema>, authorId?: string) {
  return db.$transaction(async (tx) => {
    if (!authorId) return tx.author.create({ data: { ...input, slug: await uniqueSlug(tx, "author", input.name) } });
    const author = await tx.author.update({ where: { id: authorId }, data: input });
    await refreshSearchText(tx, { authorId });
    return author;
  });
}

export async function savePublisher(input: z.output<typeof publisherSchema>, publisherId?: string) {
  try {
    return await db.$transaction(async (tx) => {
      if (!publisherId) return tx.publisher.create({ data: { ...input, slug: await uniqueSlug(tx, "publisher", input.name) } });
      const publisher = await tx.publisher.update({ where: { id: publisherId }, data: input });
      await refreshSearchText(tx, { publisherId });
      return publisher;
    });
  } catch (error) {
    translateWriteError(error);
  }
}

export async function saveCategory(input: z.output<typeof categorySchema>, categoryId?: string) {
  return db.$transaction(async (tx) => {
    if (input.parentId) {
      if (input.parentId === categoryId) throw new AppError("VALIDATION", "Kategori kendi altına taşınamaz.", { field: "parentId" });
      const parent = await tx.category.findUnique({ where: { id: input.parentId } });
      if (!parent) throw new AppError("VALIDATION", "Üst kategori bulunamadı.", { field: "parentId" });
      if (parent.parentId) throw new AppError("VALIDATION", "Alt kategorinin altına kategori eklenemez.", { field: "parentId" });
      if (categoryId && (await tx.category.count({ where: { parentId: categoryId } })) > 0) {
        throw new AppError("VALIDATION", "Alt kategorileri olan bir kategori başka kategorinin altına taşınamaz.", { field: "parentId" });
      }
    }
    if (!categoryId) return tx.category.create({ data: { ...input, slug: await uniqueSlug(tx, "category", input.name) } });
    const category = await tx.category.update({ where: { id: categoryId }, data: input });
    await refreshSearchText(tx, { categoryId });
    return category;
  });
}

const IN_USE: Record<"author" | "publisher" | "category", string> = {
  author: "Bu yazarın kitapları var. Önce kitapları başka yazara taşıyın veya silin.",
  publisher: "Bu yayınevinin kitapları var. Önce kitapları taşıyın veya silin.",
  category: "Bu kategoride kitap veya alt kategori var. Önce onları taşıyın.",
};

export async function deleteTaxonomy(kind: "author" | "publisher" | "category", recordId: string) {
  try {
    if (kind === "author") await db.author.delete({ where: { id: recordId } });
    else if (kind === "publisher") await db.publisher.delete({ where: { id: recordId } });
    else await db.category.delete({ where: { id: recordId } });
  } catch (error) {
    if (isDbError(error, "P2003")) throw new AppError("CONFLICT", IN_USE[kind]);
    if (!isDbError(error, "P2025")) throw error;
  }
}
