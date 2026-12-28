import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { parseCsv, toCsv } from "@/lib/csv";
import { getEnv, resetEnvCache } from "@/lib/env";
import { isValidIsbn13, normalizeIsbn } from "@/lib/isbn";
import { logger } from "@/lib/logger";
import { discountPercent, formatPrice, parsePrice, toPriceInput } from "@/lib/money";
import { clientIpFrom } from "@/lib/request";
import { foldTurkish, slugify, truncate } from "@/lib/text";
import { safeRedirectPath } from "@/lib/url";
import { phone } from "@/lib/validation";

afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
});

describe("para", () => {
  it.each([["129,90", 12990], ["129.9", 12990], ["1.299,90", 129990], ["₺ 45", 4500], ["72,5 TL", 7250], ["0,10", 10]])("%s → %i kuruş", (input, expected) => expect(parsePrice(input)).toBe(expected));
  it.each(["", "abc", "-5", "12,345", "1,2,3", "1e5"])("%j reddedilir", (input) => expect(parsePrice(input)).toBeNull());
  it("biçimler", () => {
    expect(formatPrice(129990)).toBe("₺1.299,90");
    expect(toPriceInput(12950)).toBe("129,50");
    expect(discountPercent(7500, 10000)).toBe(25);
    expect(discountPercent(10000, 10000)).toBeNull();
  });
});

describe("ISBN-13", () => {
  it("kontrol hanesini denetler", () => {
    expect(isValidIsbn13(normalizeIsbn("978-0-306-40615-7"))).toBe(true);
    expect(isValidIsbn13("9780306406158")).toBe(false);
    expect(isValidIsbn13("1234567890123")).toBe(false);
  });
});

describe("Türkçe metin", () => {
  it("arama ve adres için sadeleştirir", () => {
    expect(foldTurkish("İÇİMİZDEKİ Şeytan'ın ışığı")).toBe("icimizdeki seytanin isigi");
    expect(slugify("Aşk-ı Memnu")).toBe("ask-i-memnu");
    expect(slugify("  50% %_ ")).toBe("50");
  });
  it("kelime ortasından kesmez", () => expect(truncate("Kürk Mantolu Madonna romanı", 22)).toBe("Kürk Mantolu Madonna…"));
});

describe("CSV", () => {
  it("formül enjeksiyonunu ve ayraçları etkisizleştirir", () => {
    const csv = toCsv(["ad", "tutar"], [["=HYPERLINK(\"x\")", "-12,50"], ["a;b\n\"c\"", 3]]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")";-12,50`);
    expect(csv).toContain(`"a;b\n""c""";3`);
  });
  it("tırnaklı ve çok satırlı alanları okur", () => {
    expect(parseCsv('\uFEFFad;not\r\n"Bir; iki";"satır\n""alt"""\r\n\r\n')).toEqual([{ ad: "Bir; iki", not: 'satır\n"alt"' }]);
    expect(parseCsv("a,b\n1,2")).toEqual([{ a: "1", b: "2" }]);
  });
});

describe("güvenlik yardımcıları", () => {
  it("parolayı düz metin saklamaz ve her seferinde ayrı tuzlar", async () => {
    const [first, second] = await Promise.all([hashPassword("Çok-Gizli-1"), hashPassword("Çok-Gizli-1")]);
    expect(first).not.toBe(second);
    expect(first).not.toContain("Gizli");
    expect(await verifyPassword("Çok-Gizli-1", first)).toBe(true);
    expect(await verifyPassword("Çok-Gizli-2", first)).toBe(false);
    expect(await verifyPassword("x", "bozuk")).toBe(false);
  });
  it.each(["https://kotu.example", "//kotu.example", "/\\kotu.example", "javascript:alert(1)", undefined, "/\u0000"])("%j site dışına yönlendirmez", (input) => expect(safeRedirectPath(input)).toBe("/hesabim"));
  it("site içi adresi korur", () => expect(safeRedirectPath("/kitaplar?q=ali")).toBe("/kitaplar?q=ali"));
  it("istemcinin eklediği X-Forwarded-For değerine güvenmez", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "1.1.1.1, 203.0.113.9" }))).toBe("203.0.113.9");
    expect(clientIpFrom(new Headers())).toBe("bilinmiyor");
  });
  it("günlükte sırları gizler, token sayaçlarını gösterir", () => {
    const output = vi.spyOn(console, "error").mockImplementation(() => {});
    logger.error("deneme", { password: "p1", nested: { apiKey: "k1", inputTokens: 42 } });
    const line = String(output.mock.calls[0]?.[0]);
    expect(line).not.toMatch(/p1|k1/);
    expect(line).toContain("42");
    output.mockRestore();
  });
});

describe("telefon", () => {
  it.each(["0532 123 45 67", "+90 532 123 45 67", "5321234567", "(0532) 123-45-67"])("%s", (input) => expect(phone.parse(input)).toBe("+905321234567"));
  it("eksik numarayı reddeder", () => expect(phone.safeParse("0532 123").success).toBe(false));
});

describe("ortam değişkenleri", () => {
  it("eksik ve yarım yapılandırmayı açık iletiyle reddeder", () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("IYZICO_API_KEY", "yalniz-biri");
    vi.stubEnv("IYZICO_SECRET_KEY", "");
    resetEnvCache();
    expect(() => getEnv()).toThrow(/DATABASE_URL/);
    vi.stubEnv("DATABASE_URL", "postgresql://x/y");
    resetEnvCache();
    expect(() => getEnv()).toThrow(/IYZICO_SECRET_KEY/);
  });
  it("hata iletisine sır değerini yazmaz", () => {
    vi.stubEnv("BANK_IBAN", "TR-hatali-gizli-iban");
    vi.stubEnv("BANK_ACCOUNT_HOLDER", "X");
    resetEnvCache();
    expect(() => getEnv()).toThrow(/^(?!.*hatali-gizli).*BANK_IBAN/s);
  });
});

describe("robots.txt", () => {
  it("yalnızca https ile yayınlanan siteyi dizine açar", () => {
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    vi.stubEnv("APP_URL", "https://masterstore.cc");
    resetEnvCache();
    expect(robots()).toMatchObject({ rules: { allow: "/", disallow: expect.arrayContaining(["/yonetim", "/odeme", "/api/"]) }, sitemap: "https://masterstore.cc/sitemap.xml" });
  });
});
