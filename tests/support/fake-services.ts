/**
 * Test için yerel iyzico ve Gemini karşılıkları. İmzalar uygulama kodundan bağımsız olarak,
 * iyzico'nun resmî kütüphanesindeki kurallarla yazılmıştır. Gerçek servis çağrılmaz.
 */
import { createHmac, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export const FAKE_KEYS = { apiKey: "test-api-key", secretKey: "test-secret-key" };
const hmac = (message: string) => createHmac("sha256", FAKE_KEYS.secretKey).update(message).digest("hex");
const signed = (parts: unknown[]) => hmac(parts.map((part) => (typeof part === "number" ? String(part) : (part ?? ""))).join(":"));

type Json = Record<string, unknown>;
type Session = { token: string; request: Json & { callbackUrl: string; price: string; paidPrice: string; basketId: string; conversationId: string }; result: Json | null };

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
};
const sendJson = (response: ServerResponse, body: Json, status = 200) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));

async function listen(server: Server, port: number) {
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
const close = (server: Server) => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });

export async function startFakeIyzico(port = 0) {
  const sessions = new Map<string, Session>();
  const refunds: Json[] = [];
  const control = { failInitialize: false, isDown: false, refund: "success" as "success" | "failure" | "down", tamperSignature: false, retrieveCount: 0 };
  let paymentCounter = 25_000_000 + Math.floor(Math.random() * 1_000_000);

  /** Bankanın kararını belirler. `overrides` ile bozuk veya sahte yanıt üretilebilir. */
  const decide = (token: string, outcome: "success" | "failure" | "review", overrides: Json = {}) => {
    const session = sessions.get(token);
    if (!session) throw new Error("Bilinmeyen jeton");
    session.result = {
      status: "success", paymentStatus: outcome === "failure" ? "FAILURE" : "SUCCESS", paymentId: String(++paymentCounter), fraudStatus: outcome === "review" ? 0 : 1,
      conversationId: session.request.conversationId, basketId: session.request.basketId, currency: "TRY", price: Number(session.request.price), paidPrice: Number(session.request.paidPrice), token,
      cardAssociation: "MASTER_CARD", lastFourDigits: "0008",
      ...(outcome === "failure" ? { errorCode: "10051", errorMessage: "Kart limiti yetersiz, yetersiz bakiye" } : {}),
      ...overrides,
    };
  };

  const isAuthorized = (request: IncomingMessage, body: string) => {
    const [scheme, encoded = ""] = (request.headers.authorization ?? "").split(" ");
    const fields = Object.fromEntries(Buffer.from(encoded, "base64").toString().split("&").map((pair) => pair.split(":") as [string, string]));
    return scheme === "IYZWSv2" && fields.apiKey === FAKE_KEYS.apiKey && fields.signature === hmac(`${fields.randomKey}${request.url}${body}`);
  };

  const api: Record<string, (body: Json) => Json> = {
    "/payment/iyzipos/checkoutform/initialize/auth/ecom": (body) => {
      const basket = body.basketItems as { price: string }[];
      const basketTotal = basket.reduce((sum, item) => sum + Math.round(Number(item.price) * 100), 0);
      if (control.failInitialize || basketTotal !== Math.round(Number(body.price) * 100)) return { status: "failure", errorCode: "5062", errorMessage: "Sepet toplamı tutarla eşleşmiyor" };
      const token = randomUUID();
      sessions.set(token, { token, request: body as Session["request"], result: null });
      return { status: "success", conversationId: body.conversationId, token, tokenExpireTime: 1800, paymentPageUrl: `${url}/pay?token=${token}`, signature: signed([body.conversationId, token]) };
    },
    "/payment/iyzipos/checkoutform/auth/ecom/detail": (body) => {
      control.retrieveCount += 1;
      const result = sessions.get(String(body.token))?.result;
      if (!result) return { status: "failure", errorCode: "5122", errorMessage: "Ödeme formu tamamlanmadı" };
      if (result.status !== "success") return result;
      const r = result;
      const signature = signed([r.paymentStatus, r.paymentId, r.currency, r.basketId, r.conversationId, r.paidPrice, r.price, r.token]);
      return { ...r, signature: control.tamperSignature ? "00" : signature };
    },
    "/v2/payment/refund": (body) => {
      if (control.refund === "failure") return { status: "failure", errorCode: "5093", errorMessage: "İade tutarı ödenen tutardan büyük olamaz" };
      refunds.push(body);
      return { status: "success", paymentId: body.paymentId, conversationId: body.conversationId, price: Number(body.price), signature: signed([body.paymentId, body.conversationId]) };
    },
  };

  const server = createServer(async (request, response) => {
    const target = new URL(request.url ?? "/", "http://fake");
    if (request.method === "GET" && target.pathname === "/pay") {
      const token = target.searchParams.get("token") ?? "";
      const link = (outcome: string, label: string) => `<p><a href="/decide?token=${token}&outcome=${outcome}">${label}</a></p>`;
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(`<h1>Sahte iyzico (yerel test)</h1>${link("success", "Ödemeyi onayla")}${link("failure", "Ödemeyi reddet")}${link("review", "İncelemeye al")}`);
      return;
    }
    if (request.method === "GET" && target.pathname === "/decide") {
      const token = target.searchParams.get("token") ?? "";
      decide(token, target.searchParams.get("outcome") as "success");
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(`<form method="post" action="${sessions.get(token)!.request.callbackUrl}"><input type="hidden" name="token" value="${token}"></form><script>document.forms[0].submit()</script>`);
      return;
    }
    const body = await readBody(request);
    const handler = api[target.pathname];
    if (control.isDown || (control.refund === "down" && target.pathname === "/v2/payment/refund")) return void request.socket.destroy();
    if (!handler) return void sendJson(response, { status: "failure", errorMessage: "Bilinmeyen adres" }, 404);
    if (!isAuthorized(request, body)) return void sendJson(response, { status: "failure", errorCode: "1000", errorMessage: "Geçersiz imza" });
    sendJson(response, handler(JSON.parse(body) as Json));
  });
  const url = await listen(server, port);
  return { url, sessions, refunds, control, decide, webhookSignature: (p: Record<string, string>) => hmac(`${FAKE_KEYS.secretKey}${p.iyziEventType}${p.iyziPaymentId}${p.token}${p.paymentConversationId}${p.status}`), close: () => close(server) };
}

export type GeminiCall = { system_instruction: string; input: { type: string; content: { text: string }[] }[]; generation_config: Json; store: boolean; model: string };
type GeminiAnswer = { answer: string; books: number[] };

export async function startFakeGemini(port = 0) {
  const calls: { headers: IncomingMessage["headers"]; body: GeminiCall }[] = [];
  const control = {
    status: 200,
    respond: (): GeminiAnswer | string => ({ answer: "Listeden ilk kitap isteğinize uyuyor: akıcı bir anlatımı var.", books: [1] }),
  };
  const server = createServer(async (request, response) => {
    const body = JSON.parse(await readBody(request)) as GeminiCall;
    calls.push({ headers: request.headers, body });
    if (control.status !== 200) return void sendJson(response, { error: { code: control.status, message: "test hatası", status: "RESOURCE_EXHAUSTED" } }, control.status);
    const answer = control.respond();
    sendJson(response, {
      id: "test-interaction", object: "interaction", status: "completed", model: body.model,
      steps: [{ type: "model_output", content: [{ type: "text", text: typeof answer === "string" ? answer : JSON.stringify(answer) }] }],
      usage: { total_input_tokens: 640, total_output_tokens: 70, total_thought_tokens: 20, total_cached_tokens: 0, total_tokens: 730 },
    });
  });
  return { url: await listen(server, port), calls, control, close: () => close(server) };
}
