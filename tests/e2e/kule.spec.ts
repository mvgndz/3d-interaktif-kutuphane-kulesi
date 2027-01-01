import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectAccessible, expectNoSidewaysScroll } from "../support/e2e-helpers";

/** Test tarayıcısı ekran kartsız çizer; kule ancak okur seçmiş gibi çerezle açılır. */
async function openTower(page: Page) {
  await page.context().addCookies([{ name: "ms_vitrin", value: "kule", url: "http://localhost:3100" }]);
  await page.goto("/");
  await expect(page.locator('.kule-sahne[data-hazir="true"] canvas')).toBeVisible({ timeout: 60_000 });
}
const tower = (page: Page) => page.getByRole("region", { name: "3D kütüphane kulesi" });

test("kule açılır, kata tıklayınca kesit açılır, gerçek kitaplar listelenir, klasik vitrine tek tıkla dönülür", async ({ page }) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await openTower(page);
  await expect(tower(page).getByRole("heading", { name: "Bir kat seç ve içeri süzül" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  await tower(page).getByRole("navigation", { name: "Kat seçimi" }).getByRole("button", { name: /Edebiyat/ }).click();
  await expect(page).toHaveURL(/\/\?kat=2&gorunum=kesit$/);
  await expect(tower(page)).toHaveAttribute("data-kesit", "2", { timeout: 240_000 });
  await expectAccessible(page);
  await tower(page).getByRole("button", { name: "Kitaplar" }).click();
  const panel = tower(page).getByRole("region", { name: "Edebiyat" });
  await expect(panel.getByRole("heading", { name: "Edebiyat" })).toBeFocused();
  await expect(panel.getByRole("list", { name: "Bu kattan kitaplar" }).getByRole("listitem")).toHaveCount(6);
  await expect(panel.getByRole("link", { name: "Kattaki tüm kitaplar" })).toHaveAttribute("href", "/kategori/edebiyat");
  await expectAccessible(page);

  await panel.getByRole("button", { name: "Üst kat" }).click();
  await expect(page).toHaveURL(/\/\?kat=3&gorunum=kesit$/);
  await expect(tower(page)).toHaveAttribute("data-kesit", "3", { timeout: 240_000 });
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/3100\/$/);
  await expect(tower(page).getByRole("button", { name: "İçeri Gir" })).toBeFocused();

  await tower(page).getByRole("button", { name: "Klasik 2D vitrine geç" }).click();
  await expect(tower(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Sıradaki kitabınız bu rafta" })).toBeVisible();
  await expect(page.locator("[inert]")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "3D kule" })).toBeVisible();
  await expect(tower(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("kuledeki sepet rozeti, arama ve danışman mağazanın kendisine bağlıdır", async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await page.goto("/kitap/dava");
  await page.locator("main").getByRole("button", { name: "Sepete ekle" }).first().click();
  await expect(page.getByText(/sepete eklendi/i).first()).toBeVisible();
  await openTower(page);
  await expect(tower(page).getByRole("link", { name: "Sepet, 1 ürün" })).toHaveAttribute("href", "/sepet");

  await tower(page).getByRole("button", { name: "Kitap danışmanı" }).click();
  const chat = page.getByRole("dialog", { name: "Kitap danışmanı" });
  await expect(chat.getByLabel("Mesajınız")).toBeVisible();
  await chat.getByLabel("Mesajınız").click();
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();

  await tower(page).getByRole("button", { name: "Kitap ara" }).click();
  await tower(page).getByRole("searchbox").fill("dostoyevski");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/kitaplar\?q=dostoyevski/);
  await expect(page.locator("[inert]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("ekran kartı olmayan cihazda klasik vitrin kendiliğinden açılır", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Sıradaki kitabınız bu rafta" })).toBeVisible();
  await expect(tower(page)).toHaveCount(0);
});

test("betik çalışmasa da ana sayfa okunur ve gezilir", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("http://localhost:3100/");
  await expect(page.locator(".kule")).toBeHidden();
  await page.locator("main").getByRole("link", { name: "Kitaplara göz atın" }).click();
  await expect(page).toHaveURL(/\/kitaplar$/);
  await context.close();
});
