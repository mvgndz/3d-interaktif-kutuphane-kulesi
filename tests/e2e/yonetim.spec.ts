import { expect, test, type Page } from "@playwright/test";
import { ADMIN } from "../support/e2e-account";
import { collectErrors, expectAccessible, expectNoSidewaysScroll, register } from "../support/e2e-helpers";

const PATHS = ["", "/kitaplar", "/kitaplar/yeni", "/kategoriler", "/yazarlar", "/yayinevleri", "/stok", "/siparisler", "/kullanicilar", "/indirimler", "/yorumlar", "/raporlar", "/danisman", "/kayitlar"].map((path) => `/yonetim${path}`);

async function signInAsAdmin(page: Page) {
  await page.goto("/giris");
  await page.locator("main [name=email]").fill(ADMIN.email);
  await page.locator("[name=password]").fill(ADMIN.password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/yonetim$/);
}

test("ziyaretçi girişe yönlenir, müşteri paneli göremez", async ({ page }) => {
  for (const path of PATHS) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/giris\?devam=/);
  }
  await page.goto("/kayit");
  await register(page);
  await expect(page).toHaveURL(/\/hesabim$/);
  for (const path of PATHS) {
    expect((await page.goto(path))?.status(), path).toBe(404);
    await expect(page.getByRole("link", { name: "Siparişler", exact: true }), path).toHaveCount(0);
  }
  expect((await page.request.get("/api/admin/satis-raporu")).status()).toBe(403);
});

test("yönetici ekranları hatasız, erişilebilir ve ekrana sığıyor", async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await signInAsAdmin(page);
  for (const path of PATHS) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
  }
  expect(errors).toEqual([]);
});

test("yönetici stoğu ve fiyatı değiştirir, mağaza hemen güncellenir", async ({ page }) => {
  await page.goto("/kitap/pinokyo");
  const title = (await page.getByRole("heading", { level: 1 }).textContent())!.trim();
  await signInAsAdmin(page);
  await page.goto(`/yonetim/kitaplar?q=${encodeURIComponent(title)}`);
  await page.locator("main").getByRole("link", { name: title }).first().click();
  await page.locator("[name=price]").fill("123,45");
  await page.locator("[name=listPrice]").fill("");
  await page.locator("form:has([name=price]) button[type=submit]").click();
  await expect(page.getByText(/kaydedildi/i).first()).toBeVisible();
  await page.locator("[name=mode]").first().selectOption("set");
  await page.locator("[name=amount]").fill("0");
  await page.getByRole("button", { name: "Stoğu güncelle" }).click();
  await expect(page.getByText("Stok güncellendi.")).toBeVisible();
  await page.goto("/kitap/pinokyo");
  await expect(page.locator("main")).toContainText("₺123,45");
  await expect(page.locator("main")).toContainText(/tükendi/i);
});
