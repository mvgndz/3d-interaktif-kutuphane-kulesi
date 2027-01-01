import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectAccessible, expectNoSidewaysScroll } from "../support/e2e-helpers";

const SLOW = { timeout: 200_000 };
test.use({ deviceScaleFactor: 1 });
test.beforeEach(async ({ page, isMobile }) => {
  test.setTimeout(600_000);
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1024, height: 640 });
  // Ekran kartsız makinede bir kare yarım saniye sürer. Saat kare başına ilerleyince uçuşlar ve kat hazırlığı
  // makinenin hızından bağımsız, aynı sayıda karede biter.
  await page.addInitScript(() => {
    let [now, last] = [1000, -1];
    const frame = window.requestAnimationFrame.bind(window);
    performance.now = () => now;
    window.requestAnimationFrame = (run) => frame((time) => {
      if (time !== last) { last = time; now += 700; }
      run(now);
    });
  });
});

const tower = (page: Page) => page.getByRole("region", { name: "3D kütüphane kulesi" });
const canvas = (page: Page) => page.locator(".kule-sahne canvas");
const tag = (page: Page) => page.locator('.kule-kitap-etiketi[data-acik="true"] > span');
const desk = (page: Page) => page.locator(".kule-masa");
const covers = async (page: Page) => Number(await canvas(page).getAttribute("data-kapak"));

async function open(page: Page, path: string) {
  await page.context().addCookies([{ name: "ms_vitrin", value: "kule", url: "http://localhost:3100" }]);
  await page.goto(path);
  await expect(page.locator('.kule-sahne[data-hazir="true"] canvas')).toBeVisible(SLOW);
}
async function search(page: Page, text: string) {
  await page.keyboard.press("Control+k");
  const dialog = tower(page).getByRole("dialog", { name: "Kitap ara" });
  await dialog.getByRole("searchbox").fill(text);
  await expect(dialog.getByRole("list", { name: "Arama sonuçları" }).getByRole("listitem").first()).toBeVisible(SLOW);
  return dialog;
}
/** Etiketi açık kitabın ekrandaki yeri: etiketin hemen altı. */
async function pointAtBook(page: Page) {
  const box = (await tag(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height + 46 };
}

test("arama kitabı rafında gösterir; kitaba tıklayınca masa açılır, sepete ve favorilere eklenir", async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  const outside: string[] = [];
  page.on("request", (request) => { const { protocol, host } = new URL(request.url()); if (protocol.startsWith("http") && host !== "localhost:3100") outside.push(request.url()); });
  await open(page, "/");
  const dialog = await search(page, "kafka");
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  const result = dialog.getByRole("listitem").filter({ hasText: "Dava" });
  await expect(result).toContainText("₺135,00");
  await result.getByRole("button", { name: /^Rafta Göster/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?kat=2&gorunum=kesit$/);
  await expect(tag(page)).toContainText("DavaFranz Kafka₺135,00", SLOW);
  await expect.poll(() => covers(page), SLOW).toBeGreaterThan(15);

  // Kamera yerine otursun; sonra kitabın kendisine basılır.
  let before = { x: 0, y: 0 };
  await expect.poll(async () => { const at = await pointAtBook(page); const moved = Math.hypot(at.x - before.x, at.y - before.y); before = at; return moved; }, { ...SLOW, intervals: [1500] }).toBeLessThan(1);
  if (isMobile) await page.touchscreen.tap(before.x, before.y);
  else await page.mouse.click(before.x, before.y);
  await expect(desk(page).getByRole("heading", { name: "Dava" })).toBeFocused(SLOW);
  await expect(page).toHaveURL(/\/\?kat=2&gorunum=kesit&kitap=dava$/);
  await expect(desk(page)).toContainText("Okuma süresi");
  await expect(desk(page).getByRole("link", { name: "Tam ürün sayfasına git" })).toHaveAttribute("href", "/kitap/dava");
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  await desk(page).getByRole("button", { name: "Dava kitabını sepete ekle" }).click();
  await expect(tower(page).getByRole("link", { name: "Sepet, 1 ürün" })).toBeVisible(SLOW);
  await desk(page).getByRole("button", { name: "Favorilere Ekle" }).click();
  await expect(desk(page).getByRole("button", { name: "Favorilerden Çıkar" })).toHaveAttribute("aria-pressed", "true");

  // Geri tuşu önce yalnızca masayı, sonra kesiti kapatır.
  // Sepete ekleme geçmiş kaydını sıfırlasa da masa kendi adımını unutmaz: kapatınca fazladan adım kalmaz.
  await page.keyboard.press("Escape");
  await expect(desk(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?kat=2&gorunum=kesit$/);
  await page.goBack();
  await expect(page).toHaveURL(/3100\/$/);
  await expect(tower(page)).toHaveAttribute("data-evre", "outside", SLOW);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("aynı raftaki benzerleri gerçek kitapları listeler; masadan kat değişince tek geri adım kalır", async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, "/?kat=2&gorunum=kesit&kitap=dava");
  await expect(desk(page).getByRole("heading", { name: "Dava" })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100");
  await desk(page).getByRole("button", { name: "Aynı Raftaki Benzerleri Gör" }).click();
  const mates = desk(page).getByRole("region", { name: "Aynı raftaki benzerleri" });
  await expect(mates.getByRole("listitem").first()).toBeVisible();
  await expect(mates.getByRole("button", { name: /^Dava/ })).toHaveCount(0);
  await expectAccessible(page);
  await mates.getByRole("button", { name: /Suç ve Ceza/ }).click();
  await expect(desk(page).getByRole("heading", { name: "Suç ve Ceza" })).toBeVisible();
  await expect(page).toHaveURL(/kitap=suc-ve-ceza$/);
  await page.keyboard.press("Escape");
  await expect(desk(page)).toHaveCount(0);

  // Kuleden kesite, kesitten masaya, masadan başka kata: geçmişte yalnızca tek adım birikir.
  await open(page, "/");
  await tower(page).getByRole("button", { name: "Katlar", exact: true }).click();
  await expect(tower(page)).toHaveAttribute("data-kesit", "2", SLOW);
  const dialog = await search(page, "suç ve ceza");
  await dialog.getByRole("button", { name: "Hızlı İncele Suç ve Ceza" }).click();
  await expect(page).toHaveURL(/kitap=suc-ve-ceza$/);
  await tower(page).getByRole("button", { name: "Çatı Katı", exact: true }).click();
  await expect(page).toHaveURL(/\/\?gorunum=cati$/);
  await expect(desk(page)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/3100\/$/);
  expect(errors).toEqual([]);
});

test("favoriler bu tarayıcıda kalır; listeden rafa gidilir, sepete eklenir, çıkarılır", async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await open(page, "/?kitap=devlet");
  await desk(page).getByRole("button", { name: "Favorilere Ekle" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/3100\/$/);
  await page.reload();
  await expect(page.locator('.kule-sahne[data-hazir="true"] canvas')).toBeVisible(SLOW);
  if (isMobile) {
    await tower(page).getByRole("button", { name: /Kütüphane pasaportu/ }).click();
    await tower(page).getByRole("button", { name: "Favorilerim", exact: true }).click();
  } else await tower(page).getByRole("button", { name: "Favorilerim, 1 kitap" }).click();
  const panel = tower(page).getByRole("region", { name: "Favorilerim" });
  const row = panel.getByRole("list", { name: "Favori kitaplar" }).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("button", { name: /sepete ekle/ })).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await row.getByRole("button", { name: /^Rafta Göster/ }).click();
  await expect(page).toHaveURL(/\/\?kat=4&gorunum=kesit$/);
  await expect(tag(page)).toContainText("Platon", SLOW);

  if (isMobile) {
    await tower(page).getByRole("button", { name: /Kütüphane pasaportu/ }).click();
    await tower(page).getByRole("button", { name: "Favorilerim", exact: true }).click();
  } else await tower(page).getByRole("button", { name: "Favorilerim, 1 kitap" }).click();
  await row.getByRole("button", { name: /favorilerden çıkar/ }).click();
  await expect(panel).toContainText("Henüz favori kitabınız yok");
  expect(await page.evaluate(() => localStorage.getItem("ms_favoriler"))).toBeNull();
  expect(errors).toEqual([]);
});

test("yürürken aranan kitabın önüne gidilir; açılamayan kapak yerine bez cilt gelir", async ({ page }) => {
  let refused = 0;
  await page.route((url) => url.pathname === "/_next/image" && url.search.includes("baskerville"), async (route) => { refused += 1; await route.fulfill({ status: 404 }); });
  await open(page, "/?kat=2");
  await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
  await expect.poll(() => covers(page), SLOW).toBeGreaterThan(15);
  await tower(page).getByRole("button", { name: "İçeri İn & Gez" }).click();
  await expect(tower(page)).toHaveAttribute("data-yuruyor", "true");
  const dialog = await search(page, "baskerville");
  await dialog.locator("[data-sonuc]").first().click();
  await expect(page).toHaveURL(/\/\?kat=3$/);
  await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
  await expect(tower(page)).toHaveAttribute("data-yuruyor", "true");
  await expect(tag(page)).toBeVisible(SLOW);
  // Yedek kapak da hazır sayılır: ön kapakların tamamı ekran kartına gider.
  await expect.poll(() => covers(page), SLOW).toBeGreaterThanOrEqual(6);
  expect(refused).toBeLessThan(4);
});

test("360° penceresinde kitap seçilir; masa kapanınca pencere yerinde kalır", async ({ page, isMobile }) => {
  test.skip(isMobile, "Üzerine gelme yalnızca farede vardır.");
  const errors = collectErrors(page);
  await open(page, "/?kat=2&gorunum=kesit");
  await expect(tower(page)).toHaveAttribute("data-kesit", "2", SLOW);
  await tower(page).getByRole("button", { name: /Traverten Galeri, 360° görünüm/ }).click();
  await expect.poll(() => covers(page), SLOW).toBeGreaterThan(15);
  const frame = (await page.locator(".kule-oda").boundingBox())!;
  const spots = Array.from({ length: 60 }, (_, i) => ({ x: frame.x + frame.width * (0.08 + (i % 12) * 0.075), y: frame.y + frame.height * (0.4 + Math.floor(i / 12) * 0.07) }));
  let found: (typeof spots)[number] | null = null;
  for (const spot of spots) {
    await page.mouse.move(spot.x, spot.y);
    await page.waitForTimeout(900);
    if (await tag(page).count()) { found = spot; break; }
  }
  expect(found).not.toBeNull();
  const title = await tag(page).locator("b").textContent();
  await page.mouse.click(found!.x, found!.y);
  await expect(desk(page).getByRole("heading", { name: title! })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(desk(page)).toHaveCount(0);
  await expect(tower(page).getByRole("dialog", { name: "Traverten Galeri" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("masa, arama ve üst bar hiçbir genişlikte birbirini örtmez", async ({ page, isMobile }) => {
  await open(page, "/?kat=2&gorunum=kesit&kitap=dava");
  await expect(desk(page)).toBeVisible(SLOW);
  const sizes = isMobile ? [[360, 800], [390, 844], [844, 390], [667, 375]] : [[768, 1024], [768, 640], [900, 640], [1024, 768], [1280, 720], [1440, 900]];
  /** Masanın altında kalan üst bar düğmeleri ve ekrandan taşanlar. */
  const clashes = () => page.evaluate(() => {
    const sheet = document.querySelector(".kule-masa")!.getBoundingClientRect();
    const items = [...document.querySelectorAll<HTMLElement>(".kule-ust button, .kule-ust a")].filter((item) => item.offsetParent !== null);
    const boxes = items.map((item) => ({ name: item.ariaLabel ?? item.textContent, box: item.getBoundingClientRect() }));
    return [
      ...(sheet.left < -1 || sheet.right > innerWidth + 1 || sheet.bottom > innerHeight + 1 || sheet.height < 180 ? [`masa ${Math.round(sheet.width)}×${Math.round(sheet.height)}`] : []),
      ...boxes.filter(({ box }) => box.left < -1 || box.right > innerWidth + 1).map(({ name }) => `${name} taşıyor`),
      ...boxes.filter(({ box }) => box.right > sheet.left + 1 && box.left < sheet.right - 1 && box.bottom > sheet.top + 1 && box.top < sheet.bottom - 1).map(({ name }) => `masa × ${name}`),
      ...boxes.flatMap(({ name, box }, i) => boxes.slice(i + 1).filter(({ box: b }) => box.left < b.right - 1 && b.left < box.right - 1 && box.top < b.bottom - 1 && b.top < box.bottom - 1).map((other) => `${name} × ${other.name}`)),
    ];
  });
  for (const [width, height] of sizes as [number, number][]) {
    await page.setViewportSize({ width, height });
    await expect.poll(clashes, { message: `masa, ${width}×${height}`, timeout: 15_000 }).toEqual([]);
  }
  await page.keyboard.press("Control+k");
  const box = tower(page).getByRole("dialog", { name: "Kitap ara" });
  await box.getByRole("searchbox").fill("klasik");
  await expect(box.getByRole("listitem").first()).toBeVisible(SLOW);
  for (const [width, height] of sizes as [number, number][]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => { const { x, y, width: w, height: h } = (await box.boundingBox())!; return x >= 0 && y >= 0 && x + w <= width && y + h <= height; }, { message: `arama, ${width}×${height}` }).toBe(true);
    await expectNoSidewaysScroll(page);
  }
});

test.describe("hareket azaltma açıkken", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("Rafta Göster kısa kesmeyle aynı kitaba götürür", async ({ page }) => {
    const errors = collectErrors(page);
    await open(page, "/?kat=4");
    await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
    const dialog = await search(page, "dava");
    await dialog.getByRole("button", { name: "Rafta Göster Dava" }).click();
    await expect(page).toHaveURL(/\/\?kat=2$/);
    await expect(tag(page)).toContainText("Dava", SLOW);
    await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
    expect(errors).toEqual([]);
  });
});

test("klasik vitrin kulenin kitap verisini istemez, favori anahtarına dokunmaz", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/api/kule")) calls.push(request.url()); });
  await page.context().addCookies([{ name: "ms_vitrin", value: "klasik", url: "http://localhost:3100" }]);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "3D kule" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".kule-arama")).toHaveCount(0);
  expect(calls).toEqual([]);
});
