import { expect, test } from "@playwright/test";
import { collectErrors, expectAccessible, expectNoSidewaysScroll, register } from "../support/e2e-helpers";

test("ziyaretçi sepetini kurar, üye olur, ret sonrası kartla öder", async ({ page }) => {
  test.slow();
  const errors = collectErrors(page);
  await page.goto("/kitap/donusum");
  await page.locator("main").getByRole("button", { name: "Sepete ekle" }).first().click();
  await expect(page.getByText(/sepete eklendi/i).first()).toBeVisible();
  await page.goto("/sepet");
  await page.getByRole("button", { name: "Adedi artır" }).click();
  await expect(page.getByRole("link", { name: "Sepet 2 ürün" })).toBeVisible();
  await page.locator("[name=code]").fill("YOKBOYLE");
  await page.getByRole("button", { name: "Uygula" }).click();
  await expect(page.getByText("Kupon kodu geçersiz")).toBeVisible();

  await page.getByRole("link", { name: "Siparişi tamamla" }).click();
  await expect(page).toHaveURL(/\/giris/);
  await page.getByRole("link", { name: "Hesap açın" }).click();
  await register(page);
  await expect(page).toHaveURL(/\/odeme$/);

  await page.locator("[name=title]").fill("Ev");
  await page.locator("[name=phone]").fill("0532 123 45 67");
  await page.locator("[name=city]").selectOption("Ankara");
  await page.locator("[name=district]").fill("Çankaya");
  await page.locator("[name=line]").fill("Atatürk Bulvarı No 10 Daire 4");
  await page.getByRole("button", { name: "Adresi kaydet" }).click();
  await expect(page.locator("[name=addressId]").first()).toBeAttached();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Ödemeye geç" }).click();
  await expect(page.getByText(/sözleşmeleri onaylayın/)).toBeVisible();
  await page.locator("[name=acceptTerms]").check();
  await page.getByRole("button", { name: "Ödemeye geç" }).click();
  await page.getByRole("link", { name: "Ödemeyi reddet" }).click();
  await expect(page).toHaveURL(/durum=odeme-basarisiz/);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Kartla öde" }).click();
  await page.getByRole("link", { name: "Ödemeyi onayla" }).click();
  await expect(page).toHaveURL(/durum=alindi/);
  await expect(page.locator("main")).toContainText("Dönüşüm");
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  await page.goto("/sepet");
  await expect(page.getByRole("link", { name: "Sepet boş" })).toBeVisible();
  for (const path of ["/hesabim", "/hesabim/siparisler", "/hesabim/adresler", "/hesabim/ayarlar"]) {
    await page.goto(path);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
  }
  expect(errors).toEqual([]);
});

test("havale siparişi banka bilgisini gösterir ve ödeme beklemede kalır; müşteri iptal edebilir", async ({ page }) => {
  await page.goto("/kayit?devam=%2Fkitap%2Fsuc-ve-ceza");
  await register(page);
  await expect(page).toHaveURL(/\/kitap\/suc-ve-ceza$/);
  await page.locator("main").getByRole("button", { name: "Sepete ekle" }).first().click();
  await expect(page.getByText(/sepete eklendi/i).first()).toBeVisible();
  await page.goto("/odeme");
  await page.locator("[name=title]").fill("Ev");
  await page.locator("[name=phone]").fill("05321234567");
  await page.locator("[name=city]").selectOption("İzmir");
  await page.locator("[name=district]").fill("Bornova");
  await page.locator("[name=line]").fill("Kitap Sokak No 5 Daire 3");
  await page.getByRole("button", { name: "Adresi kaydet" }).click();
  await page.locator("[name=paymentMethod][value=BANK_TRANSFER]").check();
  await page.locator("[name=acceptTerms]").check();
  await page.locator("form:has([name=paymentMethod]) button[type=submit]").click();
  await expect(page).toHaveURL(/\/hesabim\/siparisler\/MS/);
  await expect(page.locator("main")).toContainText("TR33");
  await expect(page.locator("main")).toContainText(/ödeme bekle/i);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /iptal et/i }).click();
  await expect(page.locator("main")).toContainText("İptal edildi");
});

test("yavaş bağlantıda, betikler yüklenmeden basılan düğme de çalışır", async ({ page }) => {
  await page.route("**/_next/static/**/*.js", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue();
  });
  await page.goto("/kitap/dava", { waitUntil: "commit" });
  await page.locator("main").getByRole("button", { name: "Sepete ekle" }).first().click();
  await expect(page.getByText(/sepete eklendi/i).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Sepet 1 ürün" })).toBeVisible();
});
