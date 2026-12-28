import "server-only";
import { db } from "@/lib/db";
import { saveAuthor, saveBook, saveCategory, savePublisher, type CoverData } from "./service";
import type { BookInput } from "./schemas";

export type ImportRow = Omit<BookInput, "publisherId" | "authorIds" | "categoryIds"> & {
  publisher: string;
  authors: string[];
  categories: string[];
  stock: number;
};

/** Ad ile eşleştirir, yoksa oluşturur. Örnek katalog ve CSV içe aktarma aynı yolu kullanır. */
export async function importBook(row: ImportRow, cover?: CoverData): Promise<"created" | "skipped"> {
  const { publisher, authors, categories, stock, ...fields } = row;
  const duplicate = await db.book.findFirst({ where: fields.isbn ? { isbn: fields.isbn } : { title: fields.title, publisher: { name: publisher } }, select: { id: true } });
  if (duplicate) return "skipped";

  const publisherRow = (await db.publisher.findUnique({ where: { name: publisher } })) ?? (await savePublisher({ name: publisher, description: null }));
  const authorIds: string[] = [];
  for (const name of authors) authorIds.push(((await db.author.findFirst({ where: { name } })) ?? (await saveAuthor({ name, bio: null }))).id);
  const categoryIds: string[] = [];
  for (const name of categories) {
    const category = (await db.category.findFirst({ where: { name } })) ?? (await saveCategory({ name, description: null, parentId: null, sortOrder: 99 }));
    categoryIds.push(category.id);
  }
  await saveBook({ ...fields, publisherId: publisherRow!.id, authorIds, categoryIds }, { cover, initialStock: stock });
  return "created";
}
