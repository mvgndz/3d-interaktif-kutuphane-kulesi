import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { collectErrors, expectAccessible, expectNoSidewaysScroll } from "../support/e2e-helpers";

/** Yazılımla çizilen test tarayıcısında kat, makineye göre dakikalar içinde açılabilir. */
const SLOW = { timeout: 240_000 };

test.use({ deviceScaleFactor: 1, contextOptions: { reducedMotion: "reduce" } });
test.beforeEach(async ({ page, isMobile }) => {
  test.setTimeout(600_000);
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1024, height: 640 });
});

const tower = (page: Page) => page.getByRole("region", { name: "3D kütüphane kulesi" });
async function open(page: Page, path: string) {
  await page.context().addCookies([{ name: "ms_vitrin", value: "kule", url: "http://localhost:3100" }]);
  await page.goto(path);
  await expect(page.locator('.kule-sahne[data-hazir="true"] canvas')).toBeVisible(SLOW);
}
const expectOpen = (page: Page, level: number) => expect(tower(page)).toHaveAttribute("data-kesit", String(level), SLOW);
const clock = (page: Page) => tower(page).getByRole("slider", { name: "Saat" });
const pin = (page: Page, name: string) => tower(page).getByRole("group", { name: "Odalar" }).getByRole("button", { name: new RegExp(`${name}, 360° görünüm`) });

/** Sahnenin ortasındaki ortalama parlaklık (0-255) ve siyah olmayan piksel payı. */
async function light(page: Page) {
  const { width, height } = page.viewportSize()!;
  await page.waitForTimeout(600);
  const shot = await page.screenshot({ clip: { x: width * 0.15, y: height * 0.26, width: width * 0.7, height: height * 0.3 } });
  const { data } = await sharp(shot).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { mean: data.reduce((sum, value) => sum + value, 0) / data.length, filled: data.filter((value) => value > 8).length / data.length };
}

test("saat kaydırıcısı altın saatte açılır; ışık gündüzden geceye gerçekten değişir", async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, "/");
  const group = tower(page).getByRole("group", { name: "Günün saati" });
  await expect(group).toContainText("17:45");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", "17:45, Altın saat");
  await expectAccessible(page);
  await group.getByRole("button", { name: "Gün ışığı" }).click();
  await expect(group).toContainText("10:30");
  const day = await light(page);
  await clock(page).fill("720");
  await expect(group).toContainText("18:55");
  await group.getByRole("button", { name: "Gece" }).click();
  await expect(group).toContainText("21:30");
  const night = await light(page);
  expect(day.mean).toBeGreaterThan(night.mean * 2);
  // Kesitte ve meydanda da aynı saat sürer.
  await tower(page).getByRole("button", { name: "Giriş", exact: true }).click();
  await expect(tower(page)).toHaveAttribute("data-evre", "street", SLOW);
  await expect(clock(page)).toHaveValue("1000");
  expect(errors).toEqual([]);
});

test("kesit: kat menüsü ve sekmeler katı değiştirir, tek geri adım kuleye döndürür", async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, "/");
  await tower(page).getByRole("button", { name: "Katlar", exact: true }).click();
  await expect(page).toHaveURL(/\/\?kat=2&gorunum=kesit$/);
  await expectOpen(page, 2);
  await expect(tower(page).getByRole("group", { name: "Odalar" }).getByRole("button")).toHaveCount(4);
  await expect(tower(page).getByRole("status")).toContainText("4 bölüm · 25 kitap");
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  await tower(page).getByRole("button", { name: "Kat seç" }).click();
  await tower(page).getByRole("list", { name: "Katlar" }).getByRole("button", { name: /Düşünce/ }).click();
  await expect(page).toHaveURL(/\/\?kat=4&gorunum=kesit$/);
  await expectOpen(page, 4);

  await tower(page).getByRole("button", { name: "Çatı Katı", exact: true }).click();
  await expect(page).toHaveURL(/\/\?gorunum=cati$/);
  await expectOpen(page, 6);
  await expect(pin(page, "Teras & Yansıma Havuzu")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100");

  await page.goBack();
  await expect(page).toHaveURL(/3100\/$/);
  await expect(tower(page)).toHaveAttribute("data-evre", "outside", SLOW);
  await expect(tower(page)).toHaveAttribute("data-kesit", "kapali");
  expect(errors).toEqual([]);
});

test("her katın kesiti çizilir; hiçbiri karanlık kalmaz", async ({ page, isMobile }) => {
  test.skip(isMobile, "Çizim aynıdır; bir kez denetlemek yeter.");
  test.setTimeout(1_200_000);
  for (const [path, level] of [["/?kat=1&gorunum=kesit", 1], ["/?kat=3&gorunum=kesit", 3], ["/?kat=5&gorunum=kesit", 5], ["/?gorunum=cati", 6]] as const) {
    await open(page, path);
    await expectOpen(page, level);
    const { mean, filled } = await light(page);
    expect(filled, `kat ${level}`).toBeGreaterThan(0.9);
    expect(mean, `kat ${level}`).toBeGreaterThan(45);
  }
});

test.describe("hareket açıkken", () => {
  // Hareket azaltmada kesitten kesite örtüyle geçilir; kat bırakma sırası yalnızca düşey kayışta sınanır.
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("menüde başka katın üzerinde beklemek, bakılan katı yerinden kaldırmaz", async ({ page, isMobile }) => {
    test.skip(isMobile, "Dokunmatik ekranda üzerine gelme yoktur.");
    await page.setViewportSize({ width: 800, height: 560 });
    // Saat kare içinde durur: kat hazırlığı makinenin hızından bağımsız, tek karede biter. Hazırlığın son adımı
    // olan yansıma çekimi 768×1024'lük hedef ayırır; sayısı, kaç katın hazırlandığını verir.
    await page.addInitScript(() => {
      let [now, last] = [1000, -1];
      const frame = window.requestAnimationFrame.bind(window);
      const counter = { captures: 0, frames: 0 };
      Object.assign(window, { sayac: counter });
      performance.now = () => now;
      window.requestAnimationFrame = (run) => frame((time) => {
        if (time !== last) { last = time; now += 120; counter.frames += 1; }
        run(now);
      });
      const upload = WebGL2RenderingContext.prototype.texImage2D as (...args: unknown[]) => void;
      WebGL2RenderingContext.prototype.texImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
        if (args[3] === 768 && args[4] === 1024) counter.captures += 1;
        upload.apply(this, args);
      } as typeof WebGL2RenderingContext.prototype.texImage2D;
    });
    type Counter = { captures: number; frames: number };
    const count = (key: keyof Counter) => page.evaluate((name) => (window as unknown as { sayac: Counter }).sayac[name], key);
    const until = (key: keyof Counter, value: number) => page.waitForFunction(([name, least]) => (window as unknown as { sayac: Counter }).sayac[name] >= least, [key, value] as const, SLOW);

    await open(page, "/?kat=2&gorunum=kesit");
    await expectOpen(page, 2);
    const menu = tower(page).getByRole("button", { name: "Kat seç" });
    const floors = tower(page).getByRole("list", { name: "Katlar" });
    await menu.click();
    await floors.getByRole("button", { name: /Polisiye/ }).click();
    await expectOpen(page, 3);
    /** Kat planının sol yarısı; sağda menü açılır. */
    const look = async () => {
      await page.mouse.move(20, 300);
      await until("frames", (await count("frames")) + 8);
      const shot = await page.screenshot({ clip: { x: 185, y: 150, width: 260, height: 220 } });
      return sharp(shot).greyscale().resize(26, 22).raw().toBuffer();
    };
    const before = await look();
    // Üçüncü kat hazırlanınca bellekte yer açılır; bırakılan kat ekrandaki olmamalıdır.
    for (const name of [/Çocuk ve Gençlik/, /Düşünce/]) {
      const captures = await count("captures");
      await menu.click();
      await floors.getByRole("button", { name }).hover();
      await until("captures", captures + 1);
      await page.keyboard.press("Escape");
      const after = await look();
      const change = after.reduce((sum, value, i) => sum + Math.abs(value - before[i]!), 0) / after.length;
      expect(change, String(name)).toBeLessThan(6);
    }
  });
});

test("oda pini sahneden çekilmiş mini görsel gösterir", async ({ page, isMobile }) => {
  test.skip(isMobile, "Dokunmatik ekranda pin doğrudan pencereyi açar.");
  const errors = collectErrors(page);
  await open(page, "/?kat=3&gorunum=kesit");
  await expectOpen(page, 3);
  await pin(page, "Dedektif Masası").hover();
  const card = page.locator(".kule-onizleme");
  await expect(card).toContainText("Polisiye ve Bilim Kurgu · 7 kitap");
  const image = card.locator("img");
  await expect(image).toBeVisible(SLOW);
  expect(await image.getAttribute("src")).toMatch(/^blob:http:\/\/localhost:3100\//);
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(320);
  // Görsel boş değil: odanın kendi renkleri var.
  const spread = await image.evaluate((element: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: 32, height: 18 });
    const pen = canvas.getContext("2d")!;
    pen.drawImage(element, 0, 0, 32, 18);
    const { data } = pen.getImageData(0, 0, 32, 18);
    const tones = Array.from({ length: 576 }, (_, i) => data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!);
    return Math.max(...tones) - Math.min(...tones);
  });
  expect(spread).toBeGreaterThan(150);
  await page.mouse.move(5, 300);
  await expect(card).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("360° oda: pusula döner, Esc kapatır, Bu Bölümde Gez aynı odada yürütür", async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await open(page, "/?kat=2&gorunum=kesit");
  await expectOpen(page, 2);
  await pin(page, "Okuma Salonu").click();
  const room = tower(page).getByRole("dialog", { name: "Okuma Salonu" });
  await expect(room).toBeVisible();
  await expect(room).toContainText(/Kat 02 · Edebiyat · Bölüm 01/i);
  await expect(room.getByRole("button", { name: "Oda görünümünü kapat" })).toBeFocused();
  const compass = page.locator(".kule-pusula");
  const degrees = async () => parseInt((await compass.getAttribute("data-derece")) ?? "-1", 10);
  await expect.poll(degrees, SLOW).toBeGreaterThanOrEqual(0);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  // Tek tuval vardır ve pencerenin içine tam oturur.
  await expect(page.locator(".kule canvas")).toHaveCount(1);
  const [frame, canvas] = [(await page.locator(".kule-oda").boundingBox())!, (await page.locator(".kule-sahne canvas").boundingBox())!];
  for (const key of ["x", "y", "width", "height"] as const) expect(Math.abs(frame[key] - canvas[key]), key).toBeLessThan(3);

  const start = await degrees();
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Math.abs((((await degrees()) - start + 540) % 360) - 180), SLOW).toBeGreaterThan(15);
  if (!isMobile) {
    const turned = await degrees();
    const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height * 0.35];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 160, y, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((((await degrees()) - turned + 540) % 360) - 180), SLOW).toBeGreaterThan(8);
  }

  await page.keyboard.press("Escape");
  await expect(room).toHaveCount(0);
  await expect(pin(page, "Okuma Salonu")).toBeFocused();
  await expectOpen(page, 2);

  await pin(page, "Perdeli Loca").click();
  const loggia = tower(page).getByRole("dialog", { name: "Perdeli Loca" });
  await loggia.getByRole("button", { name: "Bu Bölümde Gez" }).click();
  await expect(loggia).toHaveCount(0);
  await expect(page).toHaveURL(/\/\?kat=2$/);
  await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
  await expect(tower(page)).toHaveAttribute("data-yuruyor", "true");
  await expect(tower(page).getByRole("status")).toHaveText("Kat 2 · Perdeli Loca", SLOW);
  await expect(page.locator(".kule-radar-okur")).toBeVisible();
  expect(errors).toEqual([]);
});

test("oda penceresinden gerçek kategori kitapları açılır", async ({ page }) => {
  await open(page, "/?kat=4&gorunum=kesit");
  await expectOpen(page, 4);
  await pin(page, "Filozoflar Köşesi").click();
  await tower(page).getByRole("dialog").getByRole("button", { name: "Kategori Kitapları" }).click();
  const panel = tower(page).getByRole("region", { name: "Düşünce" });
  await expect(panel.getByRole("list", { name: "Bu kattan kitaplar" }).getByRole("listitem")).toHaveCount(6);
  await expect(panel.getByRole("link", { name: "Kattaki tüm kitaplar" })).toHaveAttribute("href", "/kategori/dusunce");
  // Odak pine kaçmaz, açılan panelde kalır.
  await page.waitForTimeout(800);
  await expect(panel.getByRole("heading", { name: "Düşünce" })).toBeFocused();
});

test("oda açıkken tarayıcıda geri gidip ileri dönünce pencere boş açılmaz", async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, "/");
  await tower(page).getByRole("button", { name: "Katlar", exact: true }).click();
  await expectOpen(page, 2);
  await pin(page, "Traverten Galeri").click();
  await expect(tower(page).getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(tower(page)).toHaveAttribute("data-evre", "outside", SLOW);
  await page.goForward();
  await expect(page).toHaveURL(/\/\?kat=2&gorunum=kesit$/);
  await expectOpen(page, 2);
  await expect(tower(page).getByRole("dialog")).toHaveCount(0);
  await expect(pin(page, "Traverten Galeri")).toBeVisible();
  expect(errors).toEqual([]);
});

test("giriş: gerçek görselli üç duruş, öne çıkan seçki ve tek geri adım", async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, "/");
  await tower(page).getByRole("button", { name: "Giriş", exact: true }).click();
  await expect(page).toHaveURL(/\/\?gorunum=giris$/);
  await expect(tower(page)).toHaveAttribute("data-evre", "street", SLOW);
  const dock = tower(page).getByRole("list", { name: "Giriş noktaları" });
  await expect(dock.getByRole("listitem")).toHaveCount(3);
  await expect(dock.locator("img")).toHaveCount(3, SLOW);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await dock.getByRole("button", { name: /Yansıma Havuzu/ }).click();
  await expect(dock.getByRole("button", { name: /Yansıma Havuzu/ })).toHaveAttribute("aria-pressed", "true");
  await expect(tower(page)).toHaveAttribute("data-evre", "street", SLOW);
  await dock.getByRole("button", { name: /Öne Çıkan Seçki.*12 kitap/ }).click();
  await expect(tower(page).getByRole("region", { name: "Lobi & Öne Çıkanlar" }).getByRole("link", { name: /Kürk Mantolu Madonna/ })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/3100\/$/);
  await expect(tower(page)).toHaveAttribute("data-evre", "outside", SLOW);
  expect(errors).toEqual([]);
});

test("üst bar ve alt şerit hiçbir genişlikte üst üste binmez", async ({ page, isMobile }) => {
  const sizes = isMobile ? [[360, 800], [390, 844], [844, 390], [667, 375], [430, 800]] : [[768, 640], [844, 390], [900, 640], [1024, 640], [1280, 640], [1440, 640]];
  const clashes = () => page.evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>(".kule-ust button, .kule-ust a, .kule-alt button, .kule-saat, .kule-kat")].filter((item) => item.offsetParent !== null && !item.closest(".kule-menu"));
    const boxes = items.map((item) => ({ item, box: item.getBoundingClientRect() }));
    const scrolls = (item: HTMLElement) => item.closest(".kule-serit, .kule-duraklar, nav ul") !== null;
    return boxes.flatMap(({ item, box }, i) => [
      ...(!scrolls(item) && (box.left < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) ? [`${item.textContent} taşıyor`] : []),
      ...boxes.slice(i + 1).filter(({ item: other, box: b }) => !item.contains(other) && !other.contains(item) && box.left < b.right - 1 && b.left < box.right - 1 && box.top < b.bottom - 1 && b.top < box.bottom - 1).map((other) => `${item.textContent || item.ariaLabel} × ${other.item.textContent || other.item.ariaLabel}`),
    ]);
  });
  /** Ortasına basılamayan oda pinleri. */
  const blockedPins = () => page.evaluate(() => {
    const pins = [...document.querySelectorAll<HTMLElement>(".kule-pin > button")];
    return pins.length === 4 ? pins.filter((button) => {
      const { left, top, width, height } = button.getBoundingClientRect();
      return document.elementFromPoint(left + width / 2, top + height / 2) !== button;
    }).map((button) => button.textContent) : ["pin sayısı"];
  });
  for (const path of ["/", "/?kat=3&gorunum=kesit", "/?gorunum=giris"]) {
    await open(page, path);
    await expect(tower(page)).not.toHaveAttribute("data-evre", "moving", SLOW);
    for (const [width, height] of sizes as [number, number][]) {
      await page.setViewportSize({ width, height });
      await expect.poll(clashes, { message: `${path}, ${width}×${height}`, timeout: 15_000 }).toEqual([]);
      if (path.includes("kesit")) await expect.poll(blockedPins, { message: `pinler, ${width}×${height}`, timeout: 30_000 }).toEqual([]);
    }
  }
});
