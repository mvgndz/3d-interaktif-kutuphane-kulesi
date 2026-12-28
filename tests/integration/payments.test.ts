import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as callback } from "@/app/api/payments/iyzico/callback/route";
import { POST as webhook } from "@/app/api/payments/iyzico/webhook/route";
import { POST as maintenance } from "@/app/api/cron/maintenance/route";
import type { Order } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { cancelUnpaidOrder } from "@/modules/orders/service";
import { cancelOrderByCustomer, completeRefund, confirmBankTransfer, expirePendingOrders, markRefundFailed, refundPayment, startCardPayment, syncIyzicoPayment } from "@/modules/payments/service";
import { createBook, createUser, order, shopper, stockOf } from "../support/factories";
import { startFakeIyzico } from "../support/fake-services";

let iyzico: Awaited<ReturnType<typeof startFakeIyzico>>;
beforeAll(async () => {
  iyzico = await startFakeIyzico();
  process.env.IYZICO_BASE_URL = iyzico.url;
  resetEnvCache();
});
beforeEach(() => Object.assign(iyzico.control, { failInitialize: false, isDown: false, refund: "success", tamperSignature: false }));
afterAll(() => iyzico.close());

const reload = (item: Order) => db.order.findUniqueOrThrow({ where: { id: item.id }, include: { payments: { include: { refunds: true }, orderBy: { createdAt: "asc" } }, shipment: true } });
const tokenOf = (url: string) => new URL(url).searchParams.get("token")!;

async function checkout(stock = 5, quantity = 1) {
  const book = await createBook({ price: 12_990, stock });
  const customer = await shopper([{ book, quantity }]);
  const created = await order(customer);
  const token = tokenOf(await startCardPayment(customer.user.id, created.number, "203.0.113.7"));
  return { book, customer, order: created, token };
}
async function paid(stock = 5, quantity = 1) {
  const result = await checkout(stock, quantity);
  iyzico.decide(result.token, "success");
  await syncIyzicoPayment(result.token);
  const payment = (await reload(result.order)).payments[0]!;
  return { ...result, payment, admin: await createUser("ADMIN") };
}
const returnFromBank = (token: string, extra: Record<string, string> = {}) =>
  callback(new Request("http://localhost:3000/api/payments/iyzico/callback", { method: "POST", body: new URLSearchParams({ token, ...extra }) }));
const notify = (payload: Record<string, string>, signature?: string) =>
  webhook(new Request("http://localhost:3000/api/payments/iyzico/webhook", { method: "POST", headers: { "Content-Type": "application/json", ...(signature ? { "x-iyz-signature-v3": signature } : {}) }, body: JSON.stringify(payload) }));

describe("kart ödemesi", () => {
  it("doğru tutarı ve siparişi gönderir, açık denemeyi yeniden kullanır", async () => {
    const { customer, order: created, token } = await checkout(5, 2);
    expect(iyzico.sessions.get(token)!.request).toMatchObject({ price: "309.8", paidPrice: "309.8", basketId: created.number, currency: "TRY", enabledInstallments: [1], callbackUrl: "http://localhost:3000/api/payments/iyzico/callback" });
    expect(tokenOf(await startCardPayment(customer.user.id, created.number, "203.0.113.7"))).toBe(token);
    await expect(startCardPayment((await createUser()).id, created.number, "203.0.113.7")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("onaylanan ödemeyi doğrulayıp siparişi ilerletir", async () => {
    const { book, order: created, token } = await checkout();
    iyzico.decide(token, "success");
    const response = await returnFromBank(token);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`http://localhost:3000/hesabim/siparisler/${created.number}?durum=alindi`);
    expect(await reload(created)).toMatchObject({ status: "PAID", paidAt: expect.any(Date), shipment: { status: "PREPARING" }, payments: [{ status: "SUCCEEDED", cardLastFour: "0008" }] });
    expect((await db.book.findUniqueOrThrow({ where: { id: book.id } })).soldCount).toBe(1);
  });
  it("tarayıcı 'başarılı' dese de ödeme yapılmadıysa sipariş ödenmiş olmaz", async () => {
    const { order: created, token } = await checkout();
    await returnFromBank(token, { status: "success", paymentStatus: "SUCCESS" });
    await notify({ iyziEventType: "CHECKOUT_FORM_AUTH", iyziPaymentId: "1", token, paymentConversationId: "x", status: "SUCCESS" });
    expect((await reload(created)).status).toBe("PENDING_PAYMENT");
  });
  it("dönüş, bildirim ve görev aynı anda gelse de ödeme bir kez işlenir", async () => {
    const { book, order: created, token } = await checkout();
    iyzico.decide(token, "success");
    const results = await Promise.all(Array.from({ length: 4 }, () => syncIyzicoPayment(token)));
    expect(results.filter((result) => result?.outcome === "paid")).toHaveLength(1);
    expect((await db.book.findUniqueOrThrow({ where: { id: book.id } })).soldCount).toBe(1);
    expect(await db.orderEvent.count({ where: { orderId: created.id, toStatus: "PAID" } })).toBe(1);
  });
  it("reddedilen ödemeden sonra yeniden denenebilir", async () => {
    const { customer, order: created, token } = await checkout();
    iyzico.decide(token, "failure");
    expect((await returnFromBank(token)).headers.get("location")).toContain("durum=odeme-basarisiz");
    const second = tokenOf(await startCardPayment(customer.user.id, created.number, "203.0.113.7"));
    expect(second).not.toBe(token);
    iyzico.decide(second, "success");
    await syncIyzicoPayment(second);
    expect((await reload(created)).payments.map((payment) => payment.status)).toEqual(["FAILED", "SUCCEEDED"]);
  });
  it.each([["düşük tutar", { paidPrice: 1 }], ["başka sipariş", { basketId: "MS000000-BASKA1" }], ["başka para birimi", { currency: "USD" }]])("%s uyuşmazlığını elle incelemeye alır", async (_, overrides) => {
    const { order: created, token } = await checkout();
    iyzico.decide(token, "success", overrides);
    await syncIyzicoPayment(token);
    expect(await reload(created)).toMatchObject({ status: "PENDING_PAYMENT", attentionNote: expect.stringContaining("uyuşmadı"), payments: [{ errorCode: "MISMATCH", confirmedAt: null }] });
  });
  it("imzası bozuk yanıtı kabul etmez", async () => {
    const { order: created, token } = await checkout();
    iyzico.decide(token, "success");
    iyzico.control.tamperSignature = true;
    await expect(syncIyzicoPayment(token)).rejects.toMatchObject({ code: "EXTERNAL" });
    expect((await returnFromBank(token)).headers.get("location")).toContain("durum=dogrulanamadi");
    expect((await reload(created)).status).toBe("PENDING_PAYMENT");
  });
  it("güvenlik incelemesindeki ödeme onaylanana kadar bekler, sipariş süresi dolsa da iptal olmaz", async () => {
    const { order: created, token } = await checkout();
    iyzico.decide(token, "review");
    await syncIyzicoPayment(token);
    await db.order.update({ where: { id: created.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await expirePendingOrders()).skipped).toBe(1);
    expect((await reload(created)).status).toBe("PENDING_PAYMENT");
    iyzico.decide(token, "success");
    const run = (secret: string) => maintenance(new Request("http://localhost:3000/api/cron/maintenance", { method: "POST", headers: { Authorization: `Bearer ${secret}` } }));
    expect((await run("yanlis")).status).toBe(401);
    expect((await run(process.env.CRON_SECRET!)).status).toBe(200);
    expect((await reload(created)).status).toBe("PAID");
  });
  it("ödeme sayfası açılamazsa sipariş korunur, hata gizlenmez", async () => {
    const book = await createBook();
    const customer = await shopper([{ book }]);
    const created = await order(customer);
    iyzico.control.failInitialize = true;
    await expect(startCardPayment(customer.user.id, created.number, "203.0.113.7")).rejects.toMatchObject({ code: "EXTERNAL" });
    expect(await reload(created)).toMatchObject({ status: "PENDING_PAYMENT", payments: [{ status: "FAILED" }] });
  });
});

describe("bildirim (webhook)", () => {
  it("geçerli imzayla ödemeyi işler, geçersiz imzayı reddeder", async () => {
    const { order: created, token } = await checkout();
    iyzico.decide(token, "success");
    const payload = { iyziEventType: "CHECKOUT_FORM_AUTH", iyziPaymentId: "25000001", token, paymentConversationId: "c1", status: "SUCCESS" };
    expect((await notify(payload, "00ff")).status).toBe(401);
    expect((await reload(created)).status).toBe("PENDING_PAYMENT");
    expect((await notify(payload, iyzico.webhookSignature(payload))).status).toBe(200);
    expect((await reload(created)).status).toBe("PAID");
  });
  it("bozuk gövdeyi reddeder, bilinmeyen ödemeyi sessizce geçer, geçici hatada yeniden gönderim ister", async () => {
    const payload = { iyziEventType: "X", iyziPaymentId: "1", token: "bilinmeyen-jeton", paymentConversationId: "c", status: "SUCCESS" };
    expect((await notify({ token: "<x>" })).status).toBe(400);
    expect((await notify(payload)).status).toBe(200);
    const { token } = await checkout();
    iyzico.control.isDown = true;
    expect((await notify({ ...payload, token })).status).toBe(502);
  });
});

describe("iptal ile ödemenin yarışması", () => {
  it("ödenen siparişi müşteri iptal edemez; sonuç önce iyzico'ya sorulur", async () => {
    const { customer, order: created, token } = await checkout();
    iyzico.decide(token, "success");
    await expect(cancelOrderByCustomer(customer.user.id, created.number)).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await reload(created)).status).toBe("PAID");
  });
  it("iyzico'ya ulaşılamazken sipariş körlemesine iptal edilmez", async () => {
    const { customer, order: created } = await checkout();
    iyzico.control.isDown = true;
    await expect(cancelOrderByCustomer(customer.user.id, created.number)).rejects.toMatchObject({ code: "EXTERNAL" });
    expect((await reload(created)).status).toBe("PENDING_PAYMENT");
  });
  it("iptalden sonra gelen ödemede stok varsa sipariş canlanır", async () => {
    const { book, order: created, token } = await checkout(1);
    await cancelUnpaidOrder(created.id, "süre doldu");
    expect(await stockOf(book)).toBe(1);
    iyzico.decide(token, "success");
    await syncIyzicoPayment(token);
    expect((await reload(created)).status).toBe("PAID");
    expect(await stockOf(book)).toBe(0);
  });
  it("stok kalmadıysa yöneticiye iade uyarısı düşer", async () => {
    const { book, order: created, token } = await checkout(1);
    await cancelUnpaidOrder(created.id, "süre doldu");
    await order(await shopper([{ book }]));
    iyzico.decide(token, "success");
    await syncIyzicoPayment(token);
    expect(await reload(created)).toMatchObject({ status: "CANCELLED", attentionNote: expect.stringContaining("iade edin"), payments: [{ status: "SUCCEEDED" }] });
    expect(await stockOf(book)).toBe(0);
  });
});

describe("havale", () => {
  it("yalnızca elle onayla ödenmiş olur ve iki kez onaylanamaz", async () => {
    const [book, admin] = await Promise.all([createBook(), createUser("ADMIN")]);
    const created = await order(await shopper([{ book }]), "BANK_TRANSFER");
    expect(await reload(created)).toMatchObject({ status: "PENDING_PAYMENT", payments: [{ provider: "BANK_TRANSFER", status: "PENDING" }] });
    await confirmBankTransfer(created.id, admin.id);
    expect((await reload(created)).status).toBe("PAID");
    await expect(confirmBankTransfer(created.id, admin.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("iade", () => {
  const request = (p: Awaited<ReturnType<typeof paid>>, amount: number, restock = false) => ({ orderId: p.order.id, paymentId: p.payment.id, amount, reason: "Müşteri isteği", restock, actorId: p.admin.id, ip: "203.0.113.7" });
  it("kısmi iade siparişi açık tutar, tam iade kapatır ve stoğu geri alır", async () => {
    const p = await paid(5, 2);
    await refundPayment(request(p, 5_000));
    expect(await reload(p.order)).toMatchObject({ status: "PAID", payments: [{ status: "PARTIALLY_REFUNDED" }] });
    expect(iyzico.refunds.at(-1)).toMatchObject({ price: "50.0", paymentId: p.payment.providerPaymentId });
    await refundPayment(request(p, p.payment.amount - 5_000, true));
    expect(await reload(p.order)).toMatchObject({ status: "REFUNDED", payments: [{ status: "REFUNDED" }] });
    expect(await stockOf(p.book)).toBe(5);
    expect((await db.book.findUniqueOrThrow({ where: { id: p.book.id } })).soldCount).toBe(0);
  });
  it("ödenenden fazlası, eşzamanlı isteklerde bile iade edilemez", async () => {
    const p = await paid();
    await expect(refundPayment(request(p, p.payment.amount + 1))).rejects.toMatchObject({ field: "amount" });
    const results = await Promise.allSettled([refundPayment(request(p, p.payment.amount)), refundPayment(request(p, p.payment.amount))]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });
  it("iyzico reddederse para iade edilmiş sayılmaz ve yeniden denenebilir", async () => {
    const p = await paid();
    iyzico.control.refund = "failure";
    await expect(refundPayment(request(p, p.payment.amount))).rejects.toThrow(/reddetti/);
    expect(await reload(p.order)).toMatchObject({ status: "PAID", payments: [{ status: "SUCCEEDED", refunds: [{ status: "FAILED" }] }] });
    iyzico.control.refund = "success";
    expect(await refundPayment(request(p, p.payment.amount))).toEqual({ status: "SUCCEEDED" });
  });
  it("yanıtı gelmeyen iade tutarı kilitler; yönetici sonucu bir kez işaretler", async () => {
    const p = await paid();
    iyzico.control.refund = "down";
    expect(await refundPayment(request(p, p.payment.amount))).toEqual({ status: "PENDING" });
    iyzico.control.refund = "success";
    await expect(refundPayment(request(p, 100))).rejects.toMatchObject({ field: "amount" });
    const refund = (await reload(p.order)).payments[0]!.refunds[0]!;
    await completeRefund(refund.id, { restock: true, actorId: p.admin.id });
    expect((await reload(p.order)).status).toBe("REFUNDED");
    await expect(completeRefund(refund.id, { restock: true, actorId: p.admin.id })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(markRefundFailed(refund.id)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await stockOf(p.book)).toBe(5);
  });
});
