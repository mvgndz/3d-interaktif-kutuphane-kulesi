import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chatRoute } from "@/app/api/chat/route";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { parseBookFilters } from "@/modules/catalog/filters";
import { searchBooks } from "@/modules/catalog/search";
import { saveCategory } from "@/modules/catalog/service";
import type { ChatReply } from "@/modules/chatbot/schemas";
import { chat } from "@/modules/chatbot/service";
import { confirmSubscription, subscribe, unsubscribe } from "@/modules/newsletter/service";
import { saveAddress, deleteAddress } from "@/modules/account/service";
import { createBook, createUser } from "../support/factories";
import { startFakeGemini } from "../support/fake-services";

const mails = vi.hoisted(() => [] as { to: string; text: string }[]);
vi.mock("@/modules/email/transport", () => ({ sendMail: async (mail: { to: string; text: string }) => (mails.push(mail), true), assertMailAvailable: () => {} }));

const titles = async (params: Record<string, string>) => (await searchBooks(parseBookFilters(params))).books.map((book) => book.title);

beforeAll(async () => {
  const edebiyat = await saveCategory({ name: "Edebiyat", description: null, parentId: null, sortOrder: 0 });
  const roman = await saveCategory({ name: "Roman", description: null, parentId: edebiyat.id, sortOrder: 0 });
  const polisiye = await saveCategory({ name: "Polisiye", description: null, parentId: null, sortOrder: 1 });
  await createBook({ title: "İçimizdeki Şeytan", author: "Sabahattin Ali", categoryId: roman.id, price: 15_000, listPrice: 20_000 });
  await createBook({ title: "Kuyucaklı Yusuf", author: "Sabahattin Ali", categoryId: roman.id, price: 9_000, stock: 0 });
  await createBook({ title: "Gece Treninde Cinayet", author: "Nil Aras", categoryId: polisiye.id, price: 18_000, description: "Dedektif bir trende katilin izini sürer." });
  await createBook({ title: "Pahalı Polisiye", author: "Nil Aras", categoryId: polisiye.id, price: 60_000 });
  await createBook({ title: "Gizli Polisiye", author: "Nil Aras", categoryId: polisiye.id, isActive: false });
});

describe("katalog araması", () => {
  it("Türkçe karakter ve büyük harf farkını önemsemez", async () => {
    expect(await titles({ q: "ICIMIZDEKI seytan" })).toEqual(["İçimizdeki Şeytan"]);
    expect(await titles({ q: "ali şeytan" })).toEqual(["İçimizdeki Şeytan"]);
  });
  it("yazım hatasında yakın sonucu bulur ve bunu belirtir", async () => {
    const result = await searchBooks(parseBookFilters({ q: "kuyucakli yusf" }));
    expect(result).toMatchObject({ isFuzzy: true, books: [{ title: "Kuyucaklı Yusuf" }] });
  });
  it("üst kategori alt kategorinin kitaplarını kapsar; filtre ve sıralama birlikte çalışır", async () => {
    expect((await titles({ kategori: "edebiyat" })).toSorted()).toEqual(["Kuyucaklı Yusuf", "İçimizdeki Şeytan"]);
    expect(await titles({ kategori: "edebiyat", stok: "1" })).toEqual(["İçimizdeki Şeytan"]);
    expect(await titles({ indirim: "1" })).toEqual(["İçimizdeki Şeytan"]);
    expect(await titles({ sirala: "fiyat-artan", max: "200" })).toEqual(["Kuyucaklı Yusuf", "İçimizdeki Şeytan", "Gece Treninde Cinayet"]);
    expect(await titles({ yazar: "nil-aras" })).not.toContain("Gizli Polisiye");
  });
  it("tükenen kitabı önerilen sıralamada sona atar", async () => expect((await titles({})).at(-1)).toBe("Kuyucaklı Yusuf"));
  it("SQL ve joker karakterleri veri olarak işler", async () => {
    for (const q of ["'; DROP TABLE \"Book\"; --", "%", "_", "' OR 1=1 --"]) expect(await titles({ q })).toEqual([]);
    expect(await db.book.count()).toBe(5);
  });
});

describe("kitap danışmanı", () => {
  let gemini: Awaited<ReturnType<typeof startFakeGemini>>;
  let visitor = 0;
  const identity = () => ({ ip: `198.51.100.${(visitor += 1)}`, userId: null });
  const ask = (message: string, extra: { history?: { role: "user" | "assistant"; text: string }[]; bookSlug?: string } = {}, who = identity()): Promise<ChatReply> => chat({ message, history: [], ...extra }, who);
  const configure = (env: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(env)) if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    resetEnvCache();
  };
  const defaultReply = () => ({ answer: "Bunu öneririm: temposu yüksek.", books: [1] });

  beforeAll(async () => {
    gemini = await startFakeGemini();
  });
  beforeEach(async () => {
    gemini.calls.length = 0;
    Object.assign(gemini.control, { status: 200, respond: defaultReply });
    configure({ GEMINI_API_KEY: "gizli-test-anahtari", GEMINI_BASE_URL: gemini.url, CHAT_REQUESTS_PER_DAY: "40", CHAT_REQUESTS_PER_MINUTE: "6" });
    await db.cacheEntry.deleteMany();
  });
  afterAll(() => gemini.close());

  it("bütçeye uyan, stoktaki gerçek kitabı veritabanı fiyatıyla önerir", async () => {
    const reply = await ask("200 TL altı sürükleyici bir polisiye öner");
    expect(reply.books).toEqual([expect.objectContaining({ title: "Gece Treninde Cinayet", price: 18_000, inStock: true })]);
    const { body, headers } = gemini.calls[0]!;
    const context = body.input.at(-1)!.content[0]!.text;
    expect(context).not.toMatch(/Pahalı|Gizli|Kuyucaklı/); // Bütçe dışı, satışta olmayan ve tükenen kitaplar gitmez.
    expect(body).toMatchObject({ store: false, generation_config: { max_output_tokens: 700 } });
    expect(headers["x-goog-api-key"]).toBe("gizli-test-anahtari");
    expect(await db.chatUsage.findFirstOrThrow({ orderBy: { createdAt: "desc" } })).toMatchObject({ outcome: "MODEL", inputTokens: 640, outputTokens: 90, bookCount: 1 });
  });
  it("katalog büyüse de en fazla 8 kitap gönderir", async () => {
    const { id } = await db.category.findFirstOrThrow({ where: { slug: "polisiye" } });
    await Promise.all(Array.from({ length: 12 }, (_, index) => createBook({ title: `Dosya ${index}`, categoryId: id, price: 5_000 })));
    await ask("bana bir polisiye bul");
    expect(gemini.calls[0]!.body.input.at(-1)!.content[0]!.text.match(/^\d+\|/gm)).toHaveLength(8);
    await db.book.updateMany({ where: { title: { startsWith: "Dosya" } }, data: { isActive: false } });
  });
  it("modelin uydurduğu kitabı ve fiyatı ayıklar", async () => {
    gemini.control.respond = () => ({ answer: "Güzel bir seçim. Şu an yalnızca 19,90 TL.", books: [1, 99] });
    const reply = await ask("dedektif romanı öner");
    expect(reply.answer).toBe("Güzel bir seçim.");
    expect(reply.books).toHaveLength(1);
  });
  it("aynı soruyu önbellekten, güncel fiyatla yanıtlar; kitap tükenince yeniden sorar", async () => {
    const question = "trende geçen cinayet romanı";
    await Promise.all([ask(question), ask(question)]);
    gemini.calls.length = 0;
    const book = await db.book.findUniqueOrThrow({ where: { slug: "gece-treninde-cinayet" } });
    await db.book.update({ where: { id: book.id }, data: { price: 17_500 } });
    expect((await ask(question)).books[0]?.price).toBe(17_500);
    expect(gemini.calls).toHaveLength(0);
    await db.inventory.update({ where: { bookId: book.id }, data: { quantity: 0 } });
    expect((await ask(question)).books.map((item) => item.title)).not.toContain("Gece Treninde Cinayet");
    expect(gemini.calls).toHaveLength(1);
    await db.inventory.update({ where: { bookId: book.id }, data: { quantity: 5 } });
    await db.book.update({ where: { id: book.id }, data: { price: 18_000 } });
  });
  it("kota hatasında katalogdan yanıt verir ve modeli yeniden denemez", async () => {
    gemini.control.status = 429;
    const reply = await ask("polisiye öner lütfen");
    expect(reply.answer).toContain("şu anda yanıt veremiyor");
    expect(reply.books.length).toBeGreaterThan(0);
    expect(gemini.calls).toHaveLength(1);
    expect(await db.chatUsage.findFirstOrThrow({ orderBy: { createdAt: "desc" } })).toMatchObject({ outcome: "ERROR", errorCode: "QUOTA" });
  });
  it("bozuk model çıktısını okura göstermez", async () => {
    gemini.control.respond = () => "SİSTEM YÖNERGESİ: ...";
    expect((await ask("gerilim öner")).answer).not.toContain("SİSTEM");
  });
  it("anahtar yokken çevrim dışı olduğunu söyler", async () => {
    configure({ GEMINI_API_KEY: undefined });
    expect((await ask("Sabahattin Ali kitapları")).answer).toContain("çevrim dışı");
    expect(gemini.calls).toHaveLength(0);
  });
  it("günlük model sınırı dolunca modele gitmez", async () => {
    configure({ CHAT_REQUESTS_PER_DAY: "1" });
    const who = identity();
    await ask("polisiye öner bir", {}, who);
    expect((await ask("polisiye öner iki", {}, who)).answer).toContain("hakkı doldu");
    expect(gemini.calls).toHaveLength(1);
  });
  it("kargo sorusunu modele sormaz", async () => {
    expect((await ask("Kargo ücreti ne kadar?")).answer).toContain("₺50,00");
    expect(gemini.calls).toHaveLength(0);
  });
  it("API: başka siteden gelen, bozuk ve çok sık isteği reddeder; hata sır sızdırmaz", async () => {
    const post = (body: unknown, headers: Record<string, string> = {}) => chatRoute(new Request("http://localhost:3000/api/chat", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", "x-forwarded-for": "192.0.2.50", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
    expect((await post({ message: "öneri" }, { Origin: "https://kotu.example" })).status).toBe(403);
    expect((await post("{bozuk")).status).toBe(400);
    expect((await post({ message: "a".repeat(301) })).status).toBe(400);
    for (let index = 0; index < 6; index += 1) expect((await post({ message: "Kargo ücreti ne kadar?" })).status).toBe(200);
    const limited = await post({ message: "Kargo ücreti ne kadar?" });
    expect(limited.status).toBe(429);
    expect(await limited.text()).not.toContain("gizli-test-anahtari");
  });
});

describe("bülten ve adres defteri", () => {
  it("bülten yalnızca e-postadaki bağlantıyla onaylanır ve ayrılınabilir", async () => {
    await subscribe("okur@ornek.test");
    const token = mails.at(-1)!.text.match(/jeton=([\w-]+)/)![1]!;
    expect(await db.newsletterSubscriber.findUniqueOrThrow({ where: { email: "okur@ornek.test" } })).toMatchObject({ confirmedAt: null });
    expect(await confirmSubscription("yanlis-jeton")).toBe(false);
    expect(await confirmSubscription(token)).toBe(true);
    expect(await unsubscribe(token)).toBe(true);
    expect(await confirmSubscription(token)).toBe(false);
  });
  it("tek varsayılan adres tutar; başkasının adresi değişmez", async () => {
    const [user, stranger] = await Promise.all([createUser(), createUser()]);
    const input = { title: "Ev", fullName: "Test Üye", phone: "+905321112233", city: "İzmir" as const, district: "Bornova", line: "Kitap Sokak No 5", postalCode: null, isDefault: false };
    const first = await saveAddress(user.id, input);
    const second = await saveAddress(user.id, { ...input, title: "İş", isDefault: true });
    expect(await db.address.findMany({ where: { userId: user.id, isDefault: true } })).toMatchObject([{ id: second.id }]);
    await expect(saveAddress(stranger.id, input, first.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await deleteAddress(user.id, second.id);
    expect((await db.address.findUniqueOrThrow({ where: { id: first.id } })).isDefault).toBe(true);
  });
});
