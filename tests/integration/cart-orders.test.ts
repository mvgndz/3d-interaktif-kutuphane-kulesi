import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { addToCartAction } from "@/modules/cart/actions";
import { addToCart, applyCoupon, loadCart, mergeCarts, setCartQuantity } from "@/modules/cart/service";
import { mergeGuestCart } from "@/modules/cart/session";
import { getUserOrder } from "@/modules/orders/queries";
import { startPreparing } from "@/modules/orders/fulfilment";
import { cancelUnpaidOrder } from "@/modules/orders/service";
import { cancelOrderByCustomer, expirePendingOrders } from "@/modules/payments/service";
import { createBook, createDiscount, createUser, form, order, shopper, stockOf } from "../support/factories";
import { cookieStore } from "../support/request";

const fulfilled = (results: PromiseSettledResult<unknown>[]) => results.filter((result) => result.status === "fulfilled").length;

describe("sepet", () => {
  it("ziyaretçi sepeti çerezle kalıcıdır ve girişte üyeninkiyle birleşir", async () => {
    const [book, other, user] = await Promise.all([createBook({ stock: 3 }), createBook(), createUser()]);
    expect(await addToCartAction({ ok: false } as never, form({ bookId: book.id, quantity: "2" }))).toMatchObject({ ok: true });
    const guest = await db.cart.findUniqueOrThrow({ where: { tokenHash: sha256(cookieStore.get("ms_sepet")!.value) } });
    const mine = await db.cart.create({ data: { userId: user.id, items: { create: [{ bookId: book.id, quantity: 2 }, { bookId: other.id, quantity: 1 }] } } });
    await mergeGuestCart(user.id);
    const cart = await loadCart(mine.id);
    expect(Object.fromEntries(cart.lines.map((line) => [line.bookId, line.quantity]))).toEqual({ [book.id]: 3, [other.id]: 1 }); // 2+2, stokta 3
    expect(await db.cart.findUnique({ where: { id: guest.id } })).toBeNull();
    expect(cookieStore.get("ms_sepet")).toBeUndefined();
  });
  it("aynı ziyaretçi sepeti iki istekte iki kez eklenmez", async () => {
    const [book, user] = await Promise.all([createBook(), createUser()]);
    await db.cart.create({ data: { tokenHash: sha256("misafir"), items: { create: { bookId: book.id, quantity: 2 } } } });
    await Promise.all([mergeCarts(sha256("misafir"), user.id), mergeCarts(sha256("misafir"), user.id)]);
    expect((await db.cartItem.findFirstOrThrow({ where: { cart: { userId: user.id } } })).quantity).toBe(2);
  });
  it("eşzamanlı eklemede stok sınırını aşmaz", async () => {
    const book = await createBook({ stock: 4 });
    const { cartId } = await shopper([]);
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => addToCart(cartId, book.id, 1)));
    expect(fulfilled(results)).toBe(4);
    expect((await loadCart(cartId)).itemCount).toBe(4);
  });
  it("başka sepetin satırını değiştirmez", async () => {
    const book = await createBook();
    const [mine, theirs] = [await shopper([{ book }]), await shopper([{ book }])];
    const { lines } = await loadCart(theirs.cartId);
    await expect(setCartQuantity(mine.cartId, lines[0]!.id, 5)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("tutarı güncel fiyattan hesaplar, tükenen kitabı işaretler", async () => {
    const book = await createBook({ price: 10_000 });
    const { cartId } = await shopper([{ book, quantity: 2 }]);
    await db.book.update({ where: { id: book.id }, data: { price: 12_000 } });
    expect(await loadCart(cartId)).toMatchObject({ subtotal: 24_000, shippingFee: 5_000, total: 29_000, freeShippingRemaining: 26_000 });
    await db.inventory.update({ where: { bookId: book.id }, data: { quantity: 1 } });
    expect(await loadCart(cartId)).toMatchObject({ hasIssues: true, lines: [{ issue: "Stokta 1 adet kaldı." }] });
  });
  it("satışta olmayan kitap ve geçersiz kupon eklenmez", async () => {
    const [book, hidden] = await Promise.all([createBook(), createBook({ isActive: false })]);
    const { cartId } = await shopper([{ book }]);
    await createDiscount({ code: "BUYUK", type: "PERCENT", value: 10, minSubtotal: 99_999 });
    await expect(addToCart(cartId, hidden.id, 1)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(applyCoupon(cartId, "YOKBOYLE")).rejects.toMatchObject({ field: "code" });
    await expect(applyCoupon(cartId, "buyuk")).rejects.toThrow(/üzeri sepetlerde/);
  });
});

describe("sipariş oluşturma", () => {
  it("fiyatı dondurur, stoğu düşer, sepeti boşaltır, hareketi deftere yazar", async () => {
    const book = await createBook({ price: 10_000, stock: 5 });
    await createDiscount({ code: "ONKUPON", type: "PERCENT", value: 10 });
    const customer = await shopper([{ book, quantity: 2 }]);
    await applyCoupon(customer.cartId, "onkupon");
    const created = await order(customer);
    await db.book.update({ where: { id: book.id }, data: { price: 99_900, title: "Sonradan değişti" } });
    const saved = await getUserOrder(customer.user.id, created.number);
    expect(saved).toMatchObject({ status: "PENDING_PAYMENT", subtotal: 20_000, discountTotal: 2_000, shippingFee: 5_000, total: 23_000, couponCode: "ONKUPON", shipCity: "İzmir" });
    expect(saved?.items[0]).toMatchObject({ title: book.title, unitPrice: 10_000, quantity: 2 });
    expect(await stockOf(book)).toBe(3);
    expect((await loadCart(customer.cartId)).lines).toHaveLength(0);
    expect(await db.inventoryMovement.findMany({ where: { bookId: book.id }, orderBy: { createdAt: "asc" }, select: { delta: true, reason: true } })).toEqual([{ delta: 5, reason: "INITIAL" }, { delta: -2, reason: "ORDER_RESERVED" }]);
  });
  it("aynı form art arda gönderilirse tek sipariş oluşur", async () => {
    const book = await createBook({ stock: 5 });
    const customer = await shopper([{ book }]);
    const key = randomUUID();
    const orders = await Promise.all([order(customer, "CARD", key), order(customer, "CARD", key), order(customer, "CARD", key)]);
    expect(new Set(orders.map((item) => item.id)).size).toBe(1);
    expect(await stockOf(book)).toBe(4);
    const stranger = await shopper([{ book }]);
    await expect(order(stranger, "CARD", key)).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("son kitabı aynı anda isteyen beş kişiden yalnızca biri alır", async () => {
    const book = await createBook({ stock: 1 });
    const customers = await Promise.all(Array.from({ length: 5 }, () => shopper([{ book }])));
    const results = await Promise.allSettled(customers.map((customer) => order(customer)));
    expect(fulfilled(results)).toBe(1);
    expect(await stockOf(book)).toBe(0);
    expect(await db.orderItem.count({ where: { bookId: book.id } })).toBe(1);
  });
  it("ters sırada alınan ortak kitaplar kilitlenmeye yol açmaz", async () => {
    const [a, b] = await Promise.all([createBook({ stock: 20 }), createBook({ stock: 20 })]);
    const customers = await Promise.all(Array.from({ length: 8 }, (_, index) => shopper(index % 2 ? [{ book: a }, { book: b }] : [{ book: b }, { book: a }])));
    expect(fulfilled(await Promise.allSettled(customers.map((customer) => order(customer))))).toBe(8);
    expect([await stockOf(a), await stockOf(b)]).toEqual([12, 12]);
  });
  it("kuponun son hakkını iki sipariş birden alamaz", async () => {
    const book = await createBook();
    const coupon = await createDiscount({ code: "TEKHAK", type: "FIXED", value: 1_000, maxUses: 1 });
    const customers = [await shopper([{ book }]), await shopper([{ book }])];
    for (const customer of customers) await applyCoupon(customer.cartId, "TEKHAK");
    expect(fulfilled(await Promise.allSettled(customers.map((customer) => order(customer))))).toBe(1);
    expect((await db.discount.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);
    expect(await stockOf(book)).toBe(9);
  });
  it("boş sepeti, yetersiz stoğu ve başkasının adresini reddeder", async () => {
    const book = await createBook({ stock: 2 });
    const [customer, other] = [await shopper([{ book, quantity: 2 }]), await shopper([])];
    await expect(order(other)).rejects.toThrow("Sepetiniz boş.");
    await expect(order({ user: customer.user, address: other.address })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await db.inventory.update({ where: { bookId: book.id }, data: { quantity: 1 } });
    await expect(order(customer)).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect(await stockOf(book)).toBe(1);
    expect(await db.order.count({ where: { userId: customer.user.id } })).toBe(0);
  });
  it("yüzde yüz kuponda bile kargo ücreti ödenmeden sipariş kapanmaz", async () => {
    const book = await createBook({ price: 50_000 });
    await createDiscount({ code: "HEDIYE", type: "PERCENT", value: 100 });
    const customer = await shopper([{ book }]);
    await applyCoupon(customer.cartId, "HEDIYE");
    const created = await order(customer);
    expect(created).toMatchObject({ total: 5_000, shippingFee: 5_000, status: "PENDING_PAYMENT" });
  });
});

describe("iptal ve süre dolumu", () => {
  it("iptal stoğu ve kupon hakkını tam bir kez geri verir", async () => {
    const book = await createBook({ stock: 5 });
    const coupon = await createDiscount({ code: "GERI", type: "FIXED", value: 1_000, maxUses: 1 });
    const customer = await shopper([{ book, quantity: 3 }]);
    await applyCoupon(customer.cartId, "GERI");
    const created = await order(customer);
    const results = await Promise.all([cancelUnpaidOrder(created.id, "a"), cancelUnpaidOrder(created.id, "b")]);
    expect(results.toSorted()).toEqual([false, true]);
    expect(await stockOf(book)).toBe(5);
    expect((await db.discount.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(0);
  });
  it("üye başkasının siparişini göremez ve iptal edemez", async () => {
    const created = await order(await shopper([{ book: await createBook() }]));
    const stranger = await createUser();
    expect(await getUserOrder(stranger.id, created.number)).toBeNull();
    await expect(cancelOrderByCustomer(stranger.id, created.number)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("ödenmemiş sipariş hazırlanamaz", async () => {
    const [created, admin] = [await order(await shopper([{ book: await createBook() }])), await createUser("STAFF")];
    await expect(startPreparing(created.id, admin.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("yalnızca süresi dolan sipariş kendiliğinden kapanır", async () => {
    const book = await createBook({ stock: 5 });
    const [expired, waiting] = [await order(await shopper([{ book }]), "BANK_TRANSFER"), await order(await shopper([{ book }]), "BANK_TRANSFER")];
    await db.order.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await expirePendingOrders()).toEqual({ cancelled: 1, skipped: 0 });
    expect(await stockOf(book)).toBe(4);
    expect((await db.order.findUniqueOrThrow({ where: { id: waiting.id } })).status).toBe("PENDING_PAYMENT");
  });
});
