import "dotenv/config";
import { DAY } from "@/lib/dates";
import { db } from "@/lib/db";
import { importBook } from "@/modules/catalog/import";
import { saveAuthor, saveCategory, savePublisher } from "@/modules/catalog/service";
import { slugify } from "@/lib/text";
import { AUTHORS, BOOKS, CATEGORIES, PUBLISHERS } from "./sample/catalog";
import coverColors from "./sample/cover-colors.json";

/** Yer tutucu ISBN: biçimi ve kontrol hanesi geçerlidir, gerçek bir kitaba ait değildir. */
function placeholderIsbn(index: number): string {
  const body = `978605000${String(index + 1).padStart(3, "0")}`;
  const sum = [...body].reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3), 0);
  return body + ((10 - (sum % 10)) % 10);
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_SAMPLE_CATALOG !== "true") {
    throw new Error("Örnek katalog üretimde yalnızca SEED_SAMPLE_CATALOG=true ile yüklenir.");
  }
  for (const publisher of PUBLISHERS) if (!(await db.publisher.findUnique({ where: { name: publisher.name } }))) await savePublisher({ ...publisher });
  for (const [name, bio] of Object.entries(AUTHORS)) if (!(await db.author.findFirst({ where: { name } }))) await saveAuthor({ name, bio });
  for (const [parentIndex, parent] of CATEGORIES.entries()) {
    const root = (await db.category.findFirst({ where: { name: parent.name, parentId: null } })) ?? (await saveCategory({ name: parent.name, description: parent.description, parentId: null, sortOrder: parentIndex }));
    for (const [index, child] of parent.children.entries()) {
      if (!(await db.category.findFirst({ where: { name: child.name, parentId: root.id } }))) await saveCategory({ ...child, parentId: root.id, sortOrder: index });
    }
  }

  let created = 0;
  // Sondan başa eklenir; "yeni gelenler" listesi dizinin başındaki kitaplarla açılır.
  for (const [index, book] of [...BOOKS.entries()].reverse()) {
    const slug = slugify(book.title);
    const color = (coverColors as Record<string, string>)[slug];
    if (!color) throw new Error(`Kapak bulunamadı: ${slug}`);
    const result = await importBook(
      {
        title: book.title, subtitle: null, isbn: placeholderIsbn(index), description: book.description, language: "Türkçe", translator: null,
        pageCount: book.pages, publishedYear: book.year, binding: book.hardcover ? "HARDCOVER" : "PAPERBACK",
        price: Math.round(book.price * 100), listPrice: book.listPrice ? Math.round(book.listPrice * 100) : null,
        isActive: true, isFeatured: book.featured ?? false,
        publisher: PUBLISHERS[book.publisher].name, authors: [book.author], categories: book.categories, stock: book.stock,
      },
      { coverImage: `/covers/${slug}.webp`, coverColor: color },
    );
    if (result === "created") {
      created += 1;
      // Eklenme tarihleri dağıtılır; aksi hâlde bütün katalog "yeni" görünür.
      await db.book.update({ where: { slug }, data: { createdAt: new Date(Date.now() - ((index * 7) % 40) * 6 * DAY) } });
    }
  }
  console.log(`Örnek katalog hazır: ${created} kitap eklendi, ${BOOKS.length - created} kitap zaten vardı.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
