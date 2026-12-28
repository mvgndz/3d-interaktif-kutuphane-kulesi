import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

/**
 * iyzico REST istemcisi (IYZWSv2 imzası). Uç noktalar, alan sırası ve imza kuralları iyzico'nun
 * resmî Node.js kütüphanesi iyzipay 2.0.72 ile aynıdır; o paketin artık bakımı yapılmayan HTTP
 * bağımlılığını taşımamak için burada fetch kullanılır.
 */
const PATHS = {
  initialize: "/payment/iyzipos/checkoutform/initialize/auth/ecom",
  retrieve: "/payment/iyzipos/checkoutform/auth/ecom/detail",
  refund: "/v2/payment/refund",
} as const;

/** Ağ hatası veya zaman aşımı: iyzico'nun isteği işleyip işlemediği bilinmez. */
export class IyzicoUnreachableError extends AppError {
  constructor(cause: unknown) {
    super("EXTERNAL", "Ödeme kuruluşuna ulaşılamadı. Lütfen biraz sonra yeniden deneyin.", { cause });
    this.name = "IyzicoUnreachableError";
  }
}

function credentials() {
  const { IYZICO_API_KEY: apiKey, IYZICO_SECRET_KEY: secretKey, IYZICO_BASE_URL: baseUrl } = getEnv();
  if (!apiKey || !secretKey) throw new AppError("NOT_CONFIGURED", "Kartla ödeme şu anda kullanılamıyor.");
  return { apiKey, secretKey, baseUrl };
}

export function authorizationHeader(keys: { apiKey: string; secretKey: string }, path: string, body: string, randomKey: string): string {
  const signature = createHmac("sha256", keys.secretKey).update(randomKey + path + body).digest("hex");
  const payload = `apiKey:${keys.apiKey}&randomKey:${randomKey}&signature:${signature}`;
  return `IYZWSv2 ${Buffer.from(payload).toString("base64")}`;
}

/** Tutarlar JSON sayısı olarak gelir; imza, sondaki sıfırlar atılmış hâliyle hesaplanır. */
const signaturePart = (value: unknown) => (typeof value === "string" && /^\d+\.\d+$/.test(value) ? String(Number(value)) : String(value ?? ""));

export const responseSignature = (secretKey: string, parts: unknown[]) =>
  createHmac("sha256", secretKey).update(parts.map(signaturePart).join(":")).digest("hex");

/** 12990 → "129.9", 13000 → "130.0" (iyzico tutar biçimi) */
export function iyzicoPrice(kurus: number): string {
  const text = String(kurus / 100);
  return text.includes(".") ? text : `${text}.0`;
}

type BaseResponse = { status?: string; errorCode?: string; errorMessage?: string; signature?: string };

async function call<T extends BaseResponse>(path: string, payload: Record<string, unknown>): Promise<T> {
  const keys = credentials();
  const body = JSON.stringify(payload);
  const randomKey = `${Date.now()}${randomBytes(6).toString("hex")}`;
  try {
    const response = await fetch(new URL(path, keys.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "x-iyzi-rnd": randomKey,
        Authorization: authorizationHeader(keys, path, body, randomKey),
      },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status >= 500) throw new Error(`iyzico HTTP ${response.status}`);
    return (await response.json()) as T;
  } catch (error) {
    throw new IyzicoUnreachableError(error);
  }
}

/** Başarılı yanıtın imzası doğrulanmadan hiçbir alanı kullanılmaz. */
function assertSigned(response: BaseResponse, parts: unknown[]) {
  const expected = responseSignature(credentials().secretKey, parts);
  if (!response.signature || !safeEqual(response.signature, expected)) {
    throw new AppError("EXTERNAL", "Ödeme yanıtı doğrulanamadı.", { cause: "iyzico yanıt imzası uyuşmadı" });
  }
}

export type InitializeResponse = BaseResponse & { token?: string; conversationId?: string; paymentPageUrl?: string; tokenExpireTime?: number };

export async function initializeCheckoutForm(payload: Record<string, unknown>): Promise<InitializeResponse> {
  const response = await call<InitializeResponse>(PATHS.initialize, payload);
  if (response.status === "success") assertSigned(response, [response.conversationId, response.token]);
  return response;
}

export type RetrieveResponse = BaseResponse & {
  paymentStatus?: string;
  paymentId?: string;
  fraudStatus?: number;
  conversationId?: string;
  basketId?: string;
  currency?: string;
  price?: number | string;
  paidPrice?: number | string;
  token?: string;
  cardAssociation?: string;
  lastFourDigits?: string;
};

export async function retrieveCheckoutForm(token: string, conversationId: string): Promise<RetrieveResponse> {
  const r = await call<RetrieveResponse>(PATHS.retrieve, { locale: "tr", conversationId, token });
  if (r.status === "success") {
    assertSigned(r, [r.paymentStatus, r.paymentId, r.currency, r.basketId, r.conversationId, r.paidPrice, r.price, r.token]);
  }
  return r;
}

export type RefundResponse = BaseResponse & { paymentId?: string; conversationId?: string };

export async function refundIyzicoPayment(input: { paymentId: string; amount: number; conversationId: string; ip: string }): Promise<RefundResponse> {
  const response = await call<RefundResponse>(PATHS.refund, {
    locale: "tr", conversationId: input.conversationId, price: iyzicoPrice(input.amount), paymentId: input.paymentId, currency: "TRY", ip: input.ip,
  });
  if (response.status === "success") assertSigned(response, [response.paymentId, response.conversationId]);
  return response;
}

export type WebhookPayload = { iyziEventType: string; iyziPaymentId: string; token: string; paymentConversationId: string; status: string };

/** Barındırılan ödeme sayfası bildirimlerinin X-IYZ-SIGNATURE-V3 imzası. */
export function webhookSignature(secretKey: string, p: WebhookPayload): string {
  const message = secretKey + p.iyziEventType + p.iyziPaymentId + p.token + p.paymentConversationId + p.status;
  return createHmac("sha256", secretKey).update(message).digest("hex");
}

export const isWebhookSignatureValid = (signature: string, payload: WebhookPayload) =>
  safeEqual(signature.toLowerCase(), webhookSignature(credentials().secretKey, payload));
