import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { GET as exportSales } from "@/app/api/admin/satis-raporu/route";
import { db } from "@/lib/db";
import type { ActionState } from "@/lib/action-state";
import * as catalogActions from "@/modules/admin/catalog-actions";
import * as orderActions from "@/modules/admin/order-actions";
import * as storeActions from "@/modules/admin/store-actions";
import { getSalesByCategory, getSalesByDay, getSalesTotals, getTopBooks, lastDays } from "@/modules/admin/stats";
import { deleteBook, deleteTaxonomy, saveCategory } from "@/modules/catalog/service";
import { readCover, storeCover } from "@/modules/media/covers";
import { confirmBankTransfer, refundPayment } from "@/modules/payments/service";
import { submitReview } from "@/modules/reviews/service";
import { createBook, createUser, form, order, redirectOf, shopper, signIn, stockOf } from "../support/factories";
import { resetRequest } from "../support/request";

const IDLE = { ok: false } as ActionState;
type Action = (state: ActionState, data: FormData) => Promise<ActionState>;
const actions = Object.entries({ ...catalogActions, ...orderActions, ...storeActions }) as [string, Action][];
const ADMIN_ONLY = ["confirmBankTransferAction", "refundAction", "resolveRefundAction", "saveDiscountAction", "deleteDiscountAction", "updateUserAction"];
const FORBIDDEN = "Bu işlem için yetkiniz yok.";

async function paidOrder(price = 10_000, quantity = 1) {
  const [book, admin] = await Promise.all([createBook({ price }), createUser("ADMIN")]);
  const created = await order(await shopper([{ book, quantity }]), "BANK_TRANSFER");
  await confirmBankTransfer(created.id, admin.id);
  return { book, admin, order: created, payment: await db.payment.findFirstOrThrow({ where: { orderId: created.id } }) };
}

describe("yönetim yetkisi", () => {
  it("bütün eylemler ziyaretçiyi ve müşteriyi sunucuda reddeder", async () => {
    expect(actions.length).toBeGreaterThanOrEqual(19);
    for (const [name, action] of actions) expect(await action(IDLE, form({})), name).toEqual({ ok: false, message: "Bu işlem için giriş yapmalısınız.", fieldErrors: undefined });
    await signIn(await createUser("CUSTOMER"));
    for (const [name, action] of actions) expect((await action(IDLE, form({}))).message, name).toBe(FORBIDDEN);
    expect(await db.auditLog.count()).toBe(0);
  });
  it("personel para, indirim ve kullanıcı işlemlerini yapamaz; diğerlerini yapabilir", async () => {
    await signIn(await createUser("STAFF"));
    for (const [name, action] of actions) {
      const { message } = await action(IDLE, form({}));
      if (ADMIN_ONLY.includes(name)) expect(message, name).toBe(FORBIDDEN);
      else expect(message, name).not.toBe(FORBIDDEN);
    }
  });
  it("satış raporunu yalnızca yönetici indirir", async () => {
    const get = () => exportSales(new Request("http://localhost:3000/api/admin/satis-raporu?gun=7"));
    expect((await get()).status).toBe(401);
    await signIn(await createUser("STAFF"));
    expect((await get()).status).toBe(403);
    await signIn(await createUser("ADMIN"));
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toContain("Sipariş;Ödeme günü");
  });
});

describe("kullanıcı yönetimi", () => {
  it("rolü değiştirir, oturumları kapatır, kaydını tutar", async () => {
    const [admin, target] = await Promise.all([createUser("ADMIN"), createUser()]);
    await signIn(target);
    resetRequest();
    await signIn(admin);
    expect(await storeActions.updateUserAction(IDLE, form({ userId: target.id, role: "STAFF", isActive: "true" }))).toMatchObject({ ok: true });
    expect(await db.session.count({ where: { userId: target.id } })).toBe(0);
    expect(await db.auditLog.findFirst({ where: { entityId: target.id } })).toMatchObject({ actorId: admin.id, action: "kullanıcı.yetki", details: { role: "STAFF", isActive: true } });
    expect(await storeActions.updateUserAction(IDLE, form({ userId: admin.id, role: "CUSTOMER", isActive: "true" }))).toMatchObject({ ok: false, message: expect.stringContaining("Kendi yetkinizi") });
  });
});

describe("kitap ve stok", () => {
  it("formdan kitap ekler, günceller; adresi değişmez", async () => {
    const [template, admin] = await Promise.all([createBook(), createUser("STAFF")]);
    await signIn(admin);
    const relations = { publisherId: template.publisherId, authorIds: (await db.bookAuthor.findFirstOrThrow({ where: { bookId: template.id } })).authorId, categoryIds: (await db.bookCategory.findFirstOrThrow({ where: { bookId: template.id } })).categoryId };
    const fields = { ...relations, title: "Yeni Çıkan Kitap", description: "Panelden eklenen bir kitabın açıklaması.", language: "Türkçe", binding: "PAPERBACK", price: "129,90", initialStock: "7", isActive: "on", isbn: "978-0-306-40615-7" };
    expect(await redirectOf(catalogActions.saveBookAction(IDLE, form(fields)))).toMatch(/^\/yonetim\/kitaplar\/\w+\?durum=eklendi$/);
    const book = await db.book.findUniqueOrThrow({ where: { slug: "yeni-cikan-kitap" } });
    expect(book).toMatchObject({ price: 12_990, isbn: "9780306406157" });
    expect(await stockOf(book)).toBe(7);
    expect(await catalogActions.saveBookAction(IDLE, form({ ...fields, title: "Başka" }))).toMatchObject({ ok: false, fieldErrors: { isbn: expect.stringContaining("kayıtlı") } });
    expect(await catalogActions.saveBookAction(IDLE, form({ ...fields, bookId: book.id, title: "Adı Değişti", price: "99" }))).toMatchObject({ ok: true });
    expect(await db.book.findUniqueOrThrow({ where: { id: book.id } })).toMatchObject({ slug: "yeni-cikan-kitap", title: "Adı Değişti", price: 9_900, searchText: expect.stringContaining("adi degisti") });
    expect(await stockOf(book)).toBe(7);
  });
  it("stoğu eksiye düşürmez, eşzamanlı düzeltmeleri kaybetmez", async () => {
    const [book, admin] = await Promise.all([createBook({ stock: 5 }), createUser("STAFF")]);
    await signIn(admin);
    const adjust = (mode: string, amount: string) => catalogActions.adjustStockAction(IDLE, form({ bookId: book.id, mode, amount, lowStockThreshold: "2" }));
    expect(await adjust("add", "-6")).toMatchObject({ ok: false, fieldErrors: { amount: expect.any(String) } });
    await Promise.all([adjust("add", "3"), adjust("add", "4"), adjust("add", "-2")]);
    expect(await stockOf(book)).toBe(10);
    await adjust("set", "1");
    const { _sum } = await db.inventoryMovement.aggregate({ where: { bookId: book.id }, _sum: { delta: true } });
    expect([await stockOf(book), _sum.delta]).toEqual([1, 1]); // Hareket defteri stokla tutar.
  });
  it("siparişi olan kitap silinmez, satıştan kalkar", async () => {
    const [sold, unsold] = await Promise.all([createBook(), createBook()]);
    await order(await shopper([{ book: sold }]));
    expect([await deleteBook(sold.id), await deleteBook(unsold.id)]).toEqual(["archived", "deleted"]);
    expect((await db.book.findUniqueOrThrow({ where: { id: sold.id } })).isActive).toBe(false);
  });
  it("kategori ağacı iki seviyede kalır, dolu kategori silinmez", async () => {
    const root = await saveCategory({ name: "Kök", description: null, parentId: null, sortOrder: 0 });
    const child = await saveCategory({ name: "Dal", description: null, parentId: root.id, sortOrder: 0 });
    const base = { name: "X", description: null, sortOrder: 0 };
    await expect(saveCategory({ ...base, parentId: child.id })).rejects.toMatchObject({ field: "parentId" });
    await expect(saveCategory({ ...base, parentId: root.id }, root.id)).rejects.toMatchObject({ field: "parentId" });
    await expect(deleteTaxonomy("category", root.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await createBook({ categoryId: child.id });
    await expect(deleteTaxonomy("category", child.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("kapak yükleme", () => {
  const image = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#305070" } });
  const file = (data: Buffer | string, name = "kapak.jpg") => new File([new Uint8Array(Buffer.from(data as string))], name, { type: "image/jpeg" });
  it("görseli WebP olarak yeniden kodlar ve EXIF bilgisini atar", async () => {
    const source = await image(800, 1200).withExif({ IFD0: { Copyright: "gizli-konum" } }).jpeg().toBuffer();
    const { coverImage, coverColor } = await storeCover(file(source));
    expect(coverColor).toMatch(/^#[0-9a-f]{6}$/);
    const stored = await readCover(coverImage.split("/").at(-1)!);
    const metadata = await sharp(stored!).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 800, height: 1200 });
    expect(metadata.exif).toBeUndefined();
  });
  it("resim olmayan, SVG, küçük veya yatay dosyayı reddeder", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><script>alert(1)</script></svg>';
    for (const bad of [file("<?php echo 1;"), file(svg), file(await image(100, 150).png().toBuffer()), file(await image(900, 600).png().toBuffer())]) await expect(storeCover(bad)).rejects.toMatchObject({ field: "cover" });
  });
  it("dosya adıyla dizin dışına çıkılamaz", async () => {
    for (const name of ["../../.env", "..%2f.env", "a.webp", "x/../../y.webp"]) expect(await readCover(name)).toBeNull();
  });
});

describe("sipariş ilerletme ve rapor", () => {
  it("hazırla, kargola, teslim et sırasını ve denetim kaydını tutar", async () => {
    const p = await paidOrder();
    await signIn(await createUser("STAFF"));
    const orderId = p.order.id;
    const shipping = { orderId, carrier: "yurtici", trackingNumber: "ABC-123" };
    expect(await orderActions.shipOrderAction(IDLE, form(shipping))).toMatchObject({ ok: false, message: expect.stringContaining("geçemez") });
    expect(await orderActions.prepareOrderAction(IDLE, form({ orderId }))).toMatchObject({ ok: true });
    expect(await orderActions.shipOrderAction(IDLE, form({ ...shipping, trackingNumber: "<script>" }))).toMatchObject({ fieldErrors: { trackingNumber: expect.any(String) } });
    expect(await orderActions.shipOrderAction(IDLE, form(shipping))).toMatchObject({ ok: true });
    expect(await orderActions.cancelOrderByStaffAction(IDLE, form({ orderId, reason: "vazgeçti" }))).toMatchObject({ ok: false, message: expect.stringContaining("iade kullanın") });
    expect(await orderActions.deliverOrderAction(IDLE, form({ orderId }))).toMatchObject({ ok: true });
    expect(await db.shipment.findUniqueOrThrow({ where: { orderId } })).toMatchObject({ status: "DELIVERED", trackingNumber: "ABC-123", deliveredAt: expect.any(Date) });
    expect(await db.auditLog.count({ where: { entityId: orderId } })).toBe(3);
  });
  it("net satıştan iadeleri düşer, ödenmemiş ve tam iade edilen siparişi saymaz", async () => {
    await db.order.updateMany({ data: { paidAt: new Date("2020-01-01") } }); // Diğer testlerin siparişleri aralık dışına
    const range = lastDays(1);
    const kept = await paidOrder(10_000, 2);
    const refunded = await paidOrder(7_000);
    await order(await shopper([{ book: kept.book }]));
    const refund = (p: typeof kept, amount: number) => refundPayment({ orderId: p.order.id, paymentId: p.payment.id, amount, reason: "test", restock: false, actorId: p.admin.id, ip: "x" });
    await refund(kept, 3_000);
    await refund(refunded, refunded.payment.amount);
    expect(await getSalesTotals(range)).toEqual({ revenue: 22_000, orders: 1, units: 2, average: 22_000 });
    expect(await getSalesByDay(range)).toEqual([{ day: range.to, revenue: 22_000, orders: 1 }]);
    expect(await getTopBooks(range)).toEqual([{ label: kept.book.title, units: 2, revenue: 20_000 }]);
    expect((await getSalesByCategory(range)).reduce((sum, row) => sum + row.revenue, 0)).toBe(20_000);
    expect((await getSalesByDay(lastDays(30))).length).toBe(30);
  });
  it("yorum onaylanınca puana yansır, reddedilince çıkar", async () => {
    const p = await paidOrder();
    const buyer = await db.order.findUniqueOrThrow({ where: { id: p.order.id } });
    await submitReview(buyer.userId, p.book.id, { rating: 4, body: "Beğendim" });
    await submitReview((await createUser()).id, p.book.id, { rating: 2, body: "Beğenmedim" });
    await signIn(await createUser("STAFF"));
    const reviews = await db.review.findMany({ where: { bookId: p.book.id }, orderBy: { rating: "desc" } });
    expect(reviews.map((review) => review.isVerifiedPurchase)).toEqual([true, false]);
    const rating = async () => Number((await db.book.findUniqueOrThrow({ where: { id: p.book.id } })).ratingAverage);
    expect(await rating()).toBe(0);
    for (const review of reviews) await storeActions.moderateReviewAction(IDLE, form({ reviewId: review.id, status: "APPROVED" }));
    expect(await rating()).toBe(3);
    await storeActions.moderateReviewAction(IDLE, form({ reviewId: reviews[1]!.id, status: "REJECTED" }));
    expect(await rating()).toBe(4);
  });
});
