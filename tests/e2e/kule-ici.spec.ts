import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectAccessible, expectNoSidewaysScroll } from "../support/e2e-helpers";

/** Yazılımla çizilen test tarayıcısında bir uçuş, makineye göre dakikalar sürebilir. */
const FLIGHT = { timeout: 240_000 };

test.use({ deviceScaleFactor: 1 });
test.beforeEach(async ({ page, isMobile }) => {
  // Yazılımsal çizimde süre piksel sayısıyla artar; geniş ekran yerleşimi 1024 pikselde de aynıdır.
  if (!isMobile) await page.setViewportSize({ width: 1024, height: 640 });
});

async function openTower(page: Page, path = "/") {
  await page.context().addCookies([{ name: "ms_vitrin", value: "kule", url: "http://localhost:3100" }]);
  await page.goto(path);
  await expect(page.locator('.kule-sahne[data-hazir="true"] canvas')).toBeVisible({ timeout: 60_000 });
}
const tower = (page: Page) => page.getByRole("region", { name: "3D kütüphane kulesi" });
const expectPhase = (page: Page, phase: "outside" | "moving" | "inside") => expect(tower(page)).toHaveAttribute("data-evre", phase, FLIGHT);
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

test("camdan içeri uçar, adres katı taşır, geri tuşu kuleye döndürür", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await openTower(page);
  await tower(page).getByRole("button", { name: "İçeri Gir" }).click();
  await expect(page).toHaveURL(/\/\?kat=1$/);
  await expectPhase(page, "inside");
  await expect(tower(page).getByRole("status")).toHaveText("Kat 1 · Okuma Salonu");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100");
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await page.goBack();
  await expect(page).toHaveURL(/3100\/$/);
  await expectPhase(page, "outside");
  await expect(tower(page).getByRole("heading", { name: "Bir kat seç ve içeri süzül" })).toBeVisible();
  // Sıkı içerik güvenliği politikası dâhil, konsolda tek hata yoktur.
  expect(errors).toEqual([]);
});

test.describe("hareket azaltma açıkken", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("doğrudan bağlantı kata açılır; bakış ve kat değişir, tek geri adım çıkarır", async ({ page }) => {
    test.setTimeout(600_000);
    const errors = collectErrors(page);
    await openTower(page, "/?kat=2");
    await expectPhase(page, "inside");
    await tower(page).getByRole("button", { name: "Galeri" }).click();
    await expect(tower(page).getByRole("status")).toHaveText("Kat 2 · Traverten Galeri");
    await expectPhase(page, "inside");

    await tower(page).getByRole("button", { name: "Kitaplar" }).click();
    await expect(tower(page).getByRole("region", { name: "Edebiyat" }).getByRole("listitem").first()).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(tower(page).getByRole("region", { name: "Edebiyat" })).toHaveCount(0);

    await tower(page).getByRole("button", { name: "Kat seç" }).click();
    const floors = tower(page).getByRole("list", { name: "Katlar" });
    // Altı kat ve giriş; çatı katı en üsttedir.
    await expect(floors.getByRole("listitem")).toHaveCount(7);
    await expect(floors.getByRole("listitem").first()).toContainText("Çatı Katı");
    await expectAccessible(page);
    await floors.getByRole("button", { name: /Düşünce/ }).click();
    await expect(page).toHaveURL(/\/\?kat=4$/);
    await expectPhase(page, "inside");
    await expect(tower(page).getByRole("status")).toHaveText("Kat 4 · Okuma Salonu");

    await tower(page).getByRole("button", { name: "Kuleye Dön" }).click();
    await expect(page).toHaveURL(/3100\/$/);
    await expectPhase(page, "outside");
    await expect(tower(page).getByRole("button", { name: "İçeri Gir" })).toBeFocused();
    expect(errors).toEqual([]);
  });

  test("geçersiz kat adresi kuleyi açar", async ({ page }) => {
    test.slow();
    await openTower(page, "/?kat=42");
    await expect(tower(page).getByRole("button", { name: "İçeri Gir" })).toBeVisible();
  });

  test("danışman paneli kule arayüzünün üstüne binmez", async ({ page, isMobile }) => {
    test.skip(isMobile, "Dar ekranda danışman tam ekran açılır.");
    test.setTimeout(600_000);
    await openTower(page, "/?kat=1");
    await expectPhase(page, "inside");
    await tower(page).getByRole("button", { name: "Kitaplar" }).click();
    await tower(page).getByRole("button", { name: "Kitap danışmanı" }).click();
    const chat = page.getByRole("dialog", { name: "Kitap danışmanı" });
    await expect(chat).toBeVisible();
    await page.waitForTimeout(700);
    const panel = (await chat.boundingBox())!;
    for (const selector of [".kule-simge", ".kule-yan", '[aria-label="Bakış noktaları"]']) expect(overlap(panel, await box(page, selector)), selector).toBe(false);
  });
});

test("ekran kartı bağlamı kaybolursa klasik vitrine geçilir ve haber verilir", async ({ page }) => {
  test.slow();
  await openTower(page);
  await page.locator(".kule-sahne canvas").evaluate((canvas: HTMLCanvasElement) => canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(tower(page)).toHaveCount(0);
  await expect(page.getByText("3D görünüm durdu, klasik vitrine geçtik.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Sıradaki kitabınız bu rafta" })).toBeVisible();
});
