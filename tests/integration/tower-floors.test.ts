import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { loadTowerFloors } from "@/tower/adapters/queries";
import { createBook } from "../support/factories";

const addBook = async (title: string, categoryId: string, data: { price: number; listPrice?: number; isFeatured?: boolean; isActive?: boolean; soldCount?: number }) => {
  const book = await createBook({ title });
  return db.book.update({ where: { id: book.id }, data: { listPrice: null, isFeatured: false, soldCount: 0, ...data, categories: { deleteMany: {}, create: { categoryId } } } });
};

/** Kat kartında yazan her sayı, veritabanında elle sayılanla karşılaştırılır. */
describe("kat bilgileri gerçek veritabanından gelir", () => {
  it("boş katalogda kule açılmaz", async () => {
    expect(await loadTowerFloors()).toEqual([]);
  });

  it("fiyat aralığı yayındaki kitaplardan hesaplanır; yayından kalkan kitap aralığı değiştirmez", async () => {
    const category = await db.category.create({ data: { name: "Kat Deneme", slug: "kat-deneme" } });
    for (const [index, price] of [12_500, 8_990, 31_000].entries()) await addBook(`Yayında ${index}`, category.id, { price, isFeatured: index < 2 });
    await addBook("Yayında değil", category.id, { price: 100, isActive: false });
    await addBook("Yayında değil, pahalı", category.id, { price: 990_000, isActive: false });

    const floor = (await loadTowerFloors()).find(({ name }) => name === "Kat Deneme")!;
    expect(floor).toMatchObject({ bookCount: 3, priceRange: { min: 8_990, max: 31_000 }, href: "/kategori/kat-deneme" });
  });

  it("küçük katalogda hiçbir koleksiyon iki kata birden konmaz", async () => {
    const floors = await loadTowerFloors();
    const names = floors.map(({ name }) => name.replace(/^(Lobi|Çatı Katı) & /, ""));
    expect(new Set(names).size).toBe(names.length);
  });

  it("yeterli kategori varken çatı katı en üsttedir ve lobide olmayan gerçek bir koleksiyonu taşır", async () => {
    for (const name of ["Roman", "Tarih", "Bilim", "Sanat"]) {
      const category = await db.category.create({ data: { name: `Kat ${name}`, slug: `kat-${name.toLowerCase()}` } });
      await addBook(`${name} kitabı`, category.id, { price: 20_000, soldCount: 3 });
    }
    const floors = await loadTowerFloors();
    expect(floors.map(({ level }) => level)).toEqual(floors.map((_, index) => index + 1));
    expect(floors.filter(({ isRoof }) => isRoof)).toHaveLength(1);
    const roof = floors.at(-1)!;
    expect(roof).toMatchObject({ isRoof: true, name: "Çatı Katı & Öne Çıkanlar" });
    expect(floors[0]!.name).toBe("Lobi & Çok Satanlar");
    const featured = await db.book.aggregate({ where: { isActive: true, isFeatured: true }, _count: { _all: true }, _min: { price: true }, _max: { price: true } });
    expect(roof.bookCount).toBe(featured._count._all);
    expect(roof.priceRange).toEqual({ min: featured._min.price, max: featured._max.price });
  });
});
