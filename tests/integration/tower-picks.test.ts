import { beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/kule/route";
import { db } from "@/lib/db";
import type { Parcel, TowerBook } from "@/tower/adapters/picks-logic";
import { createBook } from "../support/factories";

const ask = async (query: string) => {
  const response = await GET(new Request(`http://localhost:3000/api/kule?${query}`));
  return { status: response.status, body: (await response.json()) as { books: TowerBook[]; parcels: Parcel[]; book: TowerBook } };
};

describe("kule önerileri gerçek veritabanından gelir", () => {
  const ids: string[] = [];
  beforeAll(async () => {
    const parent = await db.category.create({ data: { name: "Kurgu Rafı", slug: "kule-kurgu" } });
    const child = await db.category.create({ data: { name: "Polisiye", slug: "kule-polisiye", parentId: parent.id } });
    for (const [index, description] of ["Bir dedektif ve gizemli bir ceset.", "Cinayet ve vicdan üzerine.", "Sisli bir gecede başlayan gizem.", "Yayında olmayan dosya."].entries()) {
      const book = await createBook({ title: `Vaka ${index}` });
      await db.book.update({ where: { id: book.id }, data: { description, isActive: index < 3, pageCount: index === 0 ? null : 240, categories: { deleteMany: {}, create: { categoryId: child.id } } } });
      ids.push(book.id);
    }
  });

  it("vaka için polisiye rafından üç yayındaki kitap döner", async () => {
    const { status, body } = await ask("tur=oneri&iz=vaka");
    expect(status).toBe(200);
    expect(body.books.map(({ id }) => id).toSorted()).toEqual(ids.slice(0, 3).toSorted());
    const row = await db.book.findUniqueOrThrow({ where: { id: body.books[0]!.id }, include: { publisher: true, inventory: true } });
    expect(body.books[0]).toMatchObject({ title: row.title, price: row.price, publisher: row.publisher.name, description: row.description, stock: row.inventory!.quantity, categories: ["Polisiye"] });
  });

  it("birden çok iz aynı kitabı iki kez önermez", async () => {
    const { body } = await ask("tur=oneri&iz=vaka,yagmurlu,vaka");
    expect(new Set(body.books.map(({ id }) => id)).size).toBe(body.books.length);
  });

  it("paket kitabın kimliğini açmaz, açılınca gerçek kitap gelir; yayından kalkan kitap verilmez", async () => {
    const { body } = await ask("tur=surpriz&kat=1");
    expect(body.parcels.length).toBeGreaterThan(0);
    expect(JSON.stringify(body)).not.toContain("Vaka ");
    const opened = await ask(`tur=kitap&kitap=${body.parcels[0]!.id}`);
    expect(opened.body.book.id).toBe(body.parcels[0]!.id);
    expect((await ask(`tur=kitap&kitap=${ids[3]}`)).status).toBe(404);
  });

  it("geçersiz istek reddedilir", async () => {
    for (const query of ["", "tur=oneri", "tur=oneri&iz=uydurma", "tur=surpriz&kat=99", "tur=kitap&kitap=%27--"]) expect((await ask(query)).status, query).toBe(400);
  });
});
