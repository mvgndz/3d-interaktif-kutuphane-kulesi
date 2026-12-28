import { expect, test } from "@playwright/test";
import { collectErrors, expectAccessible, expectNoSidewaysScroll } from "../support/e2e-helpers";

const PAGES = ["/", "/kitaplar", "/kitap/suc-ve-ceza", "/yazarlar", "/sepet", "/giris", "/kayit", "/bilgi/kargo-ve-teslimat", "/olmayan-sayfa"];

for (const path of PAGES) {
  test(`${path} hatasız, erişilebilir ve ekrana sığıyor`, async ({ page }) => {
    const errors = collectErrors(page);
    const response = await page.goto(path);
    expect(response?.status()).toBe(path === "/olmayan-sayfa" ? 404 : 200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
    expect(errors).toEqual([]);
  });
}

test("arama, filtre ve sıralama sonuçları daraltır", async ({ page }) => {
  await page.goto("/");
  const search = page.locator("header input[type=search]:visible");
  await search.fill("dostoyevski");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/kitaplar\?q=dostoyevski/);
  await expect(page.locator("main").getByRole("link", { name: "Suç ve Ceza" }).first()).toBeVisible();
  await page.goto("/kitaplar?sirala=fiyat-artan");
  const prices = await page.locator("main article").evaluateAll((cards) => cards.map((card) => [...card.textContent!.matchAll(/₺([\d.]+,\d{2})/g)].map((match) => Number(match[1]!.replace(".", "").replace(",", "."))).at(0) ?? 0));
  expect(prices.length).toBeGreaterThan(5);
  expect(prices).toEqual(prices.toSorted((a, b) => a - b));
  await page.goto("/kitaplar?q=zzzqqq");
  await expect(page.getByText(/bulunamadı|sonuç yok|eşleşen/i).first()).toBeVisible();
});

test("kitap sayfası arama motorları için doğru veriyi taşır", async ({ page }) => {
  await page.goto("/kitap/suc-ve-ceza?utm_source=test");
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", "http://localhost:3100/kitap/suc-ve-ceza");
  const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((text) => JSON.parse(text) as { "@type": unknown; offers?: { price: string; priceCurrency: string } });
  const offer = blocks.find((block) => block.offers)?.offers;
  const visible = await page.locator("main").textContent();
  expect(offer?.priceCurrency).toBe("TRY");
  expect(visible).toContain(Number(offer?.price).toLocaleString("tr-TR", { minimumFractionDigits: 2 }));
});

test("güvenlik başlıkları, site haritası ve robots yayında", async ({ request }) => {
  const home = await request.get("/");
  const headers = home.headers();
  expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
  expect(headers).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "DENY", "strict-transport-security": expect.stringContaining("max-age") });
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/kitap/suc-ve-ceza</loc>");
  // Canlı alan adı dışındaki adresler dizine kapalıdır.
  expect(await (await request.get("/robots.txt")).text()).toMatch(/Disallow: \/\s*$/);
  expect((await request.get("/media/covers/..%2F..%2F.env")).status()).toBeGreaterThanOrEqual(400);
  expect((await request.post("/api/cron/maintenance")).status()).not.toBe(200);
});

test("danışman katalogdaki kitabı kartıyla önerir", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/kitap/suc-ve-ceza");
  await page.getByRole("button", { name: /danışman/i }).filter({ visible: true }).first().click();
  const panel = page.getByRole("dialog", { name: "Kitap danışmanı" });
  await panel.getByLabel("Mesajınız").fill("sürükleyici bir roman öner");
  await panel.getByRole("button", { name: "Gönder" }).click();
  await expect(panel.getByText("Listeden ilk kitap isteğinize uyuyor")).toBeVisible();
  await expect(panel.getByRole("link").first()).toHaveAttribute("href", /^\/kitap\//);
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  expect(errors).toEqual([]);
});
