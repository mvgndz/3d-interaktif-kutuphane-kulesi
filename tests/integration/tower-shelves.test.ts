import { beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/kule/route";
import { db } from "@/lib/db";
import type { FoundBook, ShelfBook } from "@/tower/adapters/shelf-logic";
import { loadTowerFloors } from "@/tower/adapters/queries";
import { createBook } from "../support/factories";

const ask = async <T = { books: FoundBook[]; total?: number }>(query: string) => {
  const response = await GET(new Request(`http://localhost:3000/api/kule?${query}`));
  return { status: response.status, body: (await response.json()) as T };
};

/** Raftaki, aramadaki ve favorilerdeki her bilgi veritabanındaki satırla karşılaştırılır. */
describe("kulenin rafları gerçek veritabanını taşır", () => {
  const ids: Record<string, string> = {};
  let level = 0;
  beforeAll(async () => {
    for (const [parentName, sections] of [["Anlatı", ["Roman", "Masal"]], ["Bilgi", ["Tarih"]], ["Sanat", ["Resim"]], ["Gezi", ["Rota"]]] as const) {
      const parent = await db.category.create({ data: { name: parentName, slug: `raf-${parentName.toLowerCase()}` } });
      for (const name of sections) {
        const child = await db.category.create({ data: { name, slug: `raf-${name.toLowerCase()}`, parentId: parent.id } });
        for (const kind of ["İlk", "Son"]) ids[`${kind} ${name}`] = (await createBook({ title: `${kind} ${name}`, categoryId: child.id, stock: kind === "İlk" ? 7 : 0, price: 12_300, listPrice: 15_000 })).id;
      }
    }
    await db.book.update({ where: { id: (await createBook({ title: "Yayından Kalkan", categoryId: (await db.category.findFirstOrThrow({ where: { name: "Roman" } })).id })).id }, data: { isActive: false } });
    level = (await loadTowerFloors()).find(({ name }) => name === "Anlatı")!.level;
  });

  it("raf, katın yayındaki bütün kitaplarını doğru bölüm, fiyat ve stokla verir; stoktakiler önce gelir", async () => {
    const { status, body } = await ask<{ books: ShelfBook[] }>(`tur=raf&kat=${level}`);
    expect(status).toBe(200);
    expect(body.books.map(({ title }) => title).toSorted()).toEqual(["Son Roman", "Son Masal", "İlk Roman", "İlk Masal"].toSorted());
    for (const book of body.books) {
      const row = await db.book.findUniqueOrThrow({ where: { slug: book.slug }, include: { inventory: true } });
      expect(book).toMatchObject({ id: row.id, title: row.title, price: row.price, listPrice: row.listPrice, stock: row.inventory!.quantity, coverImage: row.coverImage, section: row.title.split(" ")[1] });
    }
    const stocks = body.books.map(({ stock }) => stock > 0);
    expect(stocks).toEqual(stocks.toSorted((a, b) => Number(b) - Number(a)));
  });

  it("arama, kitabın durduğu katı söyler; yayından kalkanı bulmaz", async () => {
    const { body } = await ask("tur=ara&q=masal");
    expect(body.books.find(({ id }) => id === ids["İlk Masal"])).toMatchObject({ level, floor: "Anlatı", categories: ["Masal"], stock: 7 });
    expect((await ask("tur=ara&q=yay%C4%B1ndan kalkan")).body.books.some(({ title }) => title === "Yayından Kalkan")).toBe(false);
  });

  it("aynı rafın kitapları kendi bölümündendir ve kitabın kendisini içermez", async () => {
    const { body } = await ask(`tur=benzer&kitap=${ids["İlk Roman"]}`);
    expect(body.books.map(({ title }) => title)).toEqual(["Son Roman"]);
  });

  it("favori listesi sırayı korur, güncel stoğu okur, satıştan kalkanı düşürür", async () => {
    const gone = await db.book.findFirstOrThrow({ where: { isActive: false } });
    const order = [ids["Son Tarih"]!, gone.id, ids["İlk Roman"]!];
    const { body } = await ask(`tur=liste&kitaplar=${order.join(",")}`);
    expect(body.books.map(({ id }) => id)).toEqual([order[0], order[2]]);
    await db.inventory.update({ where: { bookId: order[2]! }, data: { quantity: 3 } });
    expect((await ask(`tur=liste&kitaplar=${order[2]}`)).body.books[0]!.stock).toBe(3);
  });

  it("kitap kısa adıyla açılır ve katını taşır; bozuk istek reddedilir", async () => {
    const { slug } = await db.book.findUniqueOrThrow({ where: { id: ids["İlk Roman"]! } });
    expect((await ask<{ book: FoundBook }>(`tur=kitap&ad=${slug}`)).body.book).toMatchObject({ id: ids["İlk Roman"], level });
    expect((await ask("tur=kitap&ad=boyle-kitap-yok")).status).toBe(404);
    for (const query of ["tur=raf", "tur=raf&kat=0", "tur=ara&q=a", "tur=kitap", "tur=liste&kitaplar=", "tur=liste&kitaplar=%27--", "tur=benzer&kitap=x", "tur=kitap&ad=%3Cb%3E"]) expect((await ask(query)).status, query).toBe(400);
  });
});
