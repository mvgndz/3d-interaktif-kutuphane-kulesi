import { describe, expect, it } from "vitest";
import { OrderStatus } from "@/generated/prisma/enums";
import { DAY, istanbulDayStart } from "@/lib/dates";
import { parseRange } from "@/modules/admin/range";
import { groupForChart, previousRange } from "@/modules/admin/stats";
import { hasPermission } from "@/modules/auth/permissions";
import { registerSchema } from "@/modules/auth/schemas";
import { filtersToQuery, parseBookFilters } from "@/modules/catalog/filters";
import { bookImportSchema, bookSchema } from "@/modules/catalog/schemas";
import { computeTotals, evaluateDiscount, type DiscountRule } from "@/modules/discounts/evaluate";
import { discountSchema } from "@/modules/discounts/schemas";
import { canTransition } from "@/modules/orders/status";
import { authorizationHeader, iyzicoPrice, responseSignature, webhookSignature, type RetrieveResponse } from "@/modules/payments/iyzico/client";
import { allocateBasket, interpretResult } from "@/modules/payments/iyzico/mapping";

const rule = (data: Partial<DiscountRule> = {}): DiscountRule => ({ code: "K", type: "PERCENT", value: 10, minSubtotal: 0, maxUses: null, perUserLimit: null, usedCount: 0, startsAt: null, endsAt: null, isActive: true, ...data });
const policy = { fee: 5000, freeThreshold: 50000 };

describe("kupon ve toplam", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  const check = (data: Partial<DiscountRule>, subtotal = 20000, userUsage = 0) => evaluateDiscount(rule(data), { subtotal, userUsage, now });
  it("indirimi kuruşta aşağı yuvarlar ve tutarı aşmaz", () => {
    expect(check({ value: 15 }, 9999)).toMatchObject({ ok: true, amount: 1499 });
    expect(check({ type: "FIXED", value: 50000 }, 20000)).toMatchObject({ ok: true, amount: 20000 });
  });
  it.each([
    [{ isActive: false }, /geçerli değil/], [{ startsAt: new Date("2026-07-01") }, /başlamadı/], [{ endsAt: new Date("2026-06-15T12:00:00Z") }, /dolmuş/],
    [{ maxUses: 5, usedCount: 5 }, /tükendi/], [{ minSubtotal: 20001 }, /üzeri/],
  ])("%o reddedilir", (data, reason) => expect(check(data)).toEqual({ ok: false, reason: expect.stringMatching(reason) }));
  it("kişi başı sınırı uygular", () => expect(check({ perUserLimit: 1 }, 20000, 1).ok).toBe(false));
  it("ücretsiz kargo sınırına indirimden sonra bakar", () => {
    expect(computeTotals(50000, null, policy)).toEqual({ subtotal: 50000, discountTotal: 0, shippingFee: 0, total: 50000 });
    expect(computeTotals(50000, { ok: true, amount: 5000, freeShipping: false }, policy)).toEqual({ subtotal: 50000, discountTotal: 5000, shippingFee: 5000, total: 50000 });
    expect(computeTotals(10000, { ok: true, amount: 0, freeShipping: true }, policy).shippingFee).toBe(0);
    expect(computeTotals(0, null, policy).total).toBe(0);
  });
});

describe("sipariş durumu", () => {
  it("ödenmemiş sipariş kargolanamaz, iade edilen sipariş değişmez", () => {
    expect(canTransition("PENDING_PAYMENT", "SHIPPED")).toBe(false);
    expect(canTransition("PENDING_PAYMENT", "PREPARING")).toBe(false);
    expect(canTransition("PAID", "CANCELLED")).toBe(false);
    expect(Object.values(OrderStatus).some((to) => canTransition("REFUNDED", to))).toBe(false);
  });
});

describe("iyzico", () => {
  const basket = { subtotal: 30000, discountTotal: 1000, shippingFee: 5000 };
  const item = (id: string, unitPrice: number, quantity = 1) => ({ id, title: id, unitPrice, quantity });
  const sum = (lines: { amount: number }[]) => lines.reduce((total, line) => total + line.amount, 0);
  it("satır toplamı sipariş toplamına kuruşu kuruşuna eşittir", () => {
    expect(sum(allocateBasket(basket, [item("a", 9999), item("b", 10001), item("c", 5000, 2)]))).toBe(34000);
    expect(sum(allocateBasket({ subtotal: 300, discountTotal: 299, shippingFee: 0 }, [item("a", 100), item("b", 100), item("c", 100)]))).toBe(1);
    for (let discountTotal = 0; discountTotal <= 700; discountTotal += 1) {
      const lines = allocateBasket({ subtotal: 700, discountTotal, shippingFee: 0 }, [item("a", 101), item("b", 33, 3), item("c", 499), item("d", 1)]);
      expect(sum(lines)).toBe(700 - discountTotal);
      expect(lines.every((line) => line.amount > 0)).toBe(true);
    }
    expect(allocateBasket({ subtotal: 100, discountTotal: 100, shippingFee: 5000 }, [item("a", 100)])).toEqual([{ id: "KARGO", name: "Kargo", amount: 5000 }]);
  });
  it("tutar biçimi resmî kütüphaneyle aynıdır", () => expect([12990, 13000, 12905, 5].map(iyzicoPrice)).toEqual(["129.9", "130.0", "129.05", "0.05"]));
  it("imzalar sır anahtarına ve içeriğe bağlıdır", () => {
    const header = authorizationHeader({ apiKey: "a", secretKey: "s" }, "/yol", "{}", "r1");
    expect(Buffer.from(header.split(" ")[1]!, "base64").toString()).toMatch(/^apiKey:a&randomKey:r1&signature:[0-9a-f]{64}$/);
    expect(authorizationHeader({ apiKey: "a", secretKey: "s" }, "/yol", "{ }", "r1")).not.toBe(header);
    expect(responseSignature("s", ["SUCCESS", 129.9])).toBe(responseSignature("s", ["SUCCESS", "129.90"]));
    const payload = { iyziEventType: "CHECKOUT_FORM_AUTH", iyziPaymentId: "1", token: "t", paymentConversationId: "c", status: "SUCCESS" };
    expect(webhookSignature("s", payload)).not.toBe(webhookSignature("s", { ...payload, status: "FAILURE" }));
  });

  const expected = { paymentId: "p1", amount: 12990, orderNumber: "MS1", token: "t1" };
  const success: RetrieveResponse = { status: "success", paymentStatus: "SUCCESS", paymentId: "99", fraudStatus: 1, conversationId: "p1", basketId: "MS1", currency: "TRY", price: 129.9, paidPrice: 129.9, token: "t1" };
  it("yalnızca bütün alanlar tutarsa ödenmiş sayar", () => {
    expect(interpretResult(expected, success)).toMatchObject({ kind: "paid", providerPaymentId: "99" });
    const mismatches: Partial<RetrieveResponse>[] = [{ paidPrice: 1 }, { price: 129.89 }, { currency: "USD" }, { basketId: "MS2" }, { conversationId: "p2" }, { token: "t2" }, { paymentId: undefined }];
    for (const change of mismatches) expect(interpretResult(expected, { ...success, ...change }).kind).toBe("mismatch");
  });
  it("inceleme, ret ve belirsiz durumlar ödenmiş sayılmaz", () => {
    expect(interpretResult(expected, { ...success, fraudStatus: 0 }).kind).toBe("pending");
    expect(interpretResult(expected, { ...success, fraudStatus: undefined }).kind).toBe("pending");
    expect(interpretResult(expected, { ...success, fraudStatus: -1 }).kind).toBe("failed");
    expect(interpretResult(expected, { ...success, paymentStatus: "INIT_THREEDS" }).kind).toBe("pending");
    expect(interpretResult(expected, { ...success, paymentStatus: "FAILURE" }).kind).toBe("failed");
    expect(interpretResult(expected, { status: "failure" }).kind).toBe("failed");
  });
});

describe("yetkiler", () => {
  it("personel ödeme, indirim ve kullanıcı yönetemez", () => {
    expect(hasPermission("STAFF", "orders:manage")).toBe(true);
    for (const permission of ["payments:manage", "discounts:manage", "users:manage", "reports:view"] as const) {
      expect(hasPermission("STAFF", permission)).toBe(false);
      expect(hasPermission("ADMIN", permission)).toBe(true);
    }
    expect(hasPermission("CUSTOMER", "dashboard:view")).toBe(false);
  });
});

describe("form şemaları", () => {
  const book = { title: "Ad", description: "Yirmi karakterden uzun açıklama", language: "Türkçe", binding: "PAPERBACK", price: "129,90", publisherId: "abcdefgh1", authorIds: "abcdefgh1", categoryIds: ["abcdefgh1", "abcdefgh2"], isActive: "on" };
  it("kitap formunu dönüştürür", () => {
    expect(bookSchema.parse(book)).toMatchObject({ price: 12990, listPrice: null, isbn: null, authorIds: ["abcdefgh1"], isActive: true, isFeatured: false });
    expect(bookSchema.safeParse({ ...book, listPrice: "100" }).success).toBe(false);
    expect(bookSchema.safeParse({ ...book, isbn: "9780306406158" }).success).toBe(false);
    expect(bookSchema.safeParse({ ...book, price: "0" }).success).toBe(false);
  });
  it("CSV satırını aynı kurallarla denetler", () => {
    const row = { baslik: "Ad", aciklama: "Yirmi karakterden uzun açıklama", yazarlar: "A Yazar | B Yazar", kategoriler: "Roman", yayinevi: "Yayın", fiyat: "90", stok: "5", cilt: "Ciltli" };
    expect(bookImportSchema.parse(row)).toMatchObject({ authors: ["A Yazar", "B Yazar"], price: 9000, stock: 5, binding: "HARDCOVER", isActive: true });
    expect(bookImportSchema.safeParse({ ...row, fiyat: "bedava" }).success).toBe(false);
  });
  it("indirim formunda türün kurallarını uygular", () => {
    const base = { code: "yaz-10", type: "PERCENT", value: "10", isActive: "on" };
    expect(discountSchema.parse({ ...base, endsOn: "2026-08-31" })).toMatchObject({ code: "YAZ-10", value: 10, endsAt: new Date("2026-08-31T21:00:00Z") });
    expect(discountSchema.parse({ ...base, type: "FIXED", value: "50,50" }).value).toBe(5050);
    expect(discountSchema.parse({ ...base, type: "FREE_SHIPPING", value: undefined }).value).toBe(0);
    for (const bad of [{ value: "101" }, { value: "" }, { type: "FIXED", value: "abc" }, { code: "ğ!" }, { startsOn: "2026-09-02", endsOn: "2026-09-01" }]) expect(discountSchema.safeParse({ ...base, ...bad }).success).toBe(false);
  });
  it("zayıf parolayı ve onaysız kaydı reddeder", () => {
    const base = { firstName: "A", lastName: "B", email: " Ali@Ornek.TEST ", password: "Guvenli-Parola", acceptTerms: "on" };
    expect(registerSchema.parse(base).email).toBe("ali@ornek.test");
    for (const bad of [{ password: "kisa" }, { password: "aaaaaaaaaaaa" }, { acceptTerms: undefined }, { email: "ali@" }]) expect(registerSchema.safeParse({ ...base, ...bad }).success).toBe(false);
  });
});

describe("liste adresleri ve rapor aralığı", () => {
  it("bozuk parametreyi yok sayar, geçerliyi geri üretir", () => {
    expect(parseBookFilters({ sayfa: "-3", sirala: "x'; DROP", min: "abc", kategori: "../etc" })).toMatchObject({ page: 1, sort: "onerilen", minPrice: undefined, category: undefined });
    const query = filtersToQuery(parseBookFilters({ q: "sabahattin ali", max: "150", stok: "1", sirala: "fiyat-artan", sayfa: "2" }));
    expect(query).toBe("?q=sabahattin+ali&max=150%2C00&stok=1&sirala=fiyat-artan&sayfa=2");
  });
  it("aralığı İstanbul gününe göre kurar", () => {
    const now = new Date("2026-03-10T22:30:00Z"); // İstanbul'da 11 Mart
    expect(parseRange({ gun: "7" }, now)).toEqual({ from: "2026-03-05", to: "2026-03-11", preset: 7 });
    expect(parseRange({ bas: "2026-02-30", bitis: "2026-03-01" }, now).preset).toBe(30);
    expect(parseRange({ bas: "2026-01-01", bitis: "2026-01-31" }, now)).toEqual({ from: "2026-01-01", to: "2026-01-31" });
    expect(previousRange({ from: "2026-03-05", to: "2026-03-11" })).toEqual({ from: "2026-02-26", to: "2026-03-04" });
  });
  it("uzun aralığı toplamı değiştirmeden haftalara böler", () => {
    const start = istanbulDayStart("2026-01-01").getTime();
    const days = Array.from({ length: 120 }, (_, index) => ({ day: new Date(start + index * DAY).toISOString().slice(0, 10), revenue: index, orders: 1 }));
    const { points, unit } = groupForChart(days);
    expect(unit).toBe("week");
    expect(points).toHaveLength(18);
    expect(points.reduce((sum, point) => sum + point.revenue, 0)).toBe(7140);
  });
});
