import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectAccessible, expectNoSidewaysScroll } from "../support/e2e-helpers";

/** Yazılımla çizilen test tarayıcısında kat, makineye göre dakikalar içinde açılabilir. */
const SLOW = { timeout: 240_000 };

test.use({ deviceScaleFactor: 1, contextOptions: { reducedMotion: "reduce" } });
test.beforeEach(async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1024, height: 640 });
});

const tower = (page: Page) => page.getByRole("region", { name: "3D kütüphane kulesi" });
async function openFloor(page: Page, level: number) {
  test.setTimeout(600_000);
  await page.context().addCookies([{ name: "ms_vitrin", value: "kule", url: "http://localhost:3100" }]);
  await page.goto(`/?kat=${level}`);
  await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
}
const startWalking = async (page: Page) => {
  await tower(page).getByRole("button", { name: "İçeri İn & Gez" }).click();
  await expect.poll(() => position(page), SLOW).not.toBeNull();
};
const position = (page: Page) => page.locator(".kule-radar svg g[transform^='translate']:has(> .kule-radar-okur)").evaluate((group) => {
  const [, x, z] = /translate\((\S+) (\S+)\)/.exec(group.getAttribute("transform") ?? "") ?? [];
  return x === undefined ? null : { x: Number(x), z: Number(z) };
}).catch(() => null);
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const moved = async (page: Page, from: { x: number; z: number }) => distance((await position(page)) ?? from, from);

test("yürür: tuşla, zemine ve radara tıklayarak; sabit bakışa ve kuleye döner", async ({ page, isMobile }) => {
  test.skip(isMobile, "Dokunmatik yürüyüş aşağıda denenir.");
  const errors = collectErrors(page);
  await openFloor(page, 2);
  await startWalking(page);
  await expect(page.getByText("WASD: Yürü")).toBeVisible();
  await expectAccessible(page);
  const views = tower(page).getByRole("group", { name: "Bakış noktaları" });

  // Başlangıç bakışında bu nokta boş zemindir: tıklayınca yürünür, odak kulenin dışına düşse de Esc sabit bakışa döndürür.
  const start = (await position(page))!;
  await page.mouse.click(500, 520);
  await expect.poll(() => moved(page, start), SLOW).toBeGreaterThan(0.2);
  await expect(page.getByText("WASD: Yürü")).toBeHidden();
  expect(await page.evaluate(() => document.activeElement!.contains(document.querySelector(".kule")))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(views).toBeVisible();
  await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);

  await startWalking(page);
  const second = (await position(page))!;
  await page.keyboard.down("KeyW");
  await expect.poll(() => moved(page, second), SLOW).toBeGreaterThan(0.4);
  await page.keyboard.up("KeyW");
  await tower(page).getByRole("button", { name: "Yürüyüş ipuçları" }).click();
  await tower(page).getByRole("button", { name: "Yürüyüş ipuçları" }).click();

  const third = (await position(page))!;
  const radar = (await page.locator(".kule-radar").boundingBox())!;
  await page.mouse.click(radar.x + radar.width * 0.5, radar.y + radar.height * 0.93);
  await expect.poll(() => moved(page, third), SLOW).toBeGreaterThan(1.5);

  // Panel açıkken ilk Esc paneli kapatır, okur yürümeyi sürdürür; ikincisi sabit bakışa döner.
  await tower(page).getByRole("button", { name: "Sürpriz kitap" }).click();
  const panel = tower(page).getByRole("region", { name: "Kapağa değil, hikâyeye âşık ol" });
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(views).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(views).toBeVisible();
  await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
  await tower(page).getByRole("button", { name: "Kuleye Dön" }).click();
  await expect(page).toHaveURL(/3100\/$/);
  expect(errors).toEqual([]);
});

test("alt şeritteki düğmeler hiçbir genişlikte üst üste binmez", async ({ page, isMobile }) => {
  test.skip(isMobile, "Dar ekranda satırlar zaten alt alta dizilir.");
  await openFloor(page, 3);
  /** Görünen düğmelerden birbirine veya radara değenler ile ekrandan taşanlar. */
  const clashes = () => page.evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>(".kule-ust button, .kule-ust a, .kule-ipuclari[data-acik=true], .kule-alt button, .kule-alt [role=status], .kule-radar, .kule-yan")].filter((element) => element.offsetParent !== null || element.matches(".kule-ipuclari, .kule-radar, .kule-yan"));
    const boxes = items.map((element) => ({ name: element.textContent.slice(0, 24) || element.className.toString(), box: element.getBoundingClientRect() }));
    return boxes.flatMap(({ name, box }, i) => [
      ...(box.left < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1 ? [`${name} taşıyor`] : []),
      ...boxes.slice(i + 1).filter(({ box: other }) => box.left < other.right - 1 && other.left < box.right - 1 && box.top < other.bottom - 1 && other.top < box.bottom - 1).map((other) => `${name} × ${other.name}`),
    ]);
  });
  const check = async (state: string) => {
    for (const width of [768, 820, 900, 1000, 1024, 1180, 1280]) {
      await page.setViewportSize({ width, height: 640 });
      await expect.poll(clashes, { message: `${state}, ${width} piksel`, timeout: 15_000 }).toEqual([]);
    }
  };
  await check("sabit bakış");
  await tower(page).getByRole("button", { name: "Kitaplar" }).click();
  await check("panel açık");
  await page.keyboard.press("Escape");
  await startWalking(page);
  await check("yürüyüş");
});

test("dokunmatik kol yürütür, yan panel açılınca kalkar", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Kol yalnızca dokunmatik ekranda çizilir.");
  await openFloor(page, 3);
  await startWalking(page);
  await expectNoSidewaysScroll(page);
  // İpucu çubuğu sekmelerin ve kat menüsünün altında durur.
  const hint = (await page.locator('.kule-ipuclari[data-acik="true"]').boundingBox())!;
  // Dar ekranda gizlenen favori simgesinin yeri yoktur; yalnızca görünen düğmeler ölçülür.
  for (const button of await page.locator(".kule-ust button:visible").all()) {
    const { y, height } = (await button.boundingBox())!;
    expect(y + height).toBeLessThanOrEqual(hint.y + 1);
  }
  const start = (await position(page))!;
  const stick = page.locator(".kule-kol");
  const box = (await stick.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 38);
  await expect.poll(() => moved(page, start), SLOW).toBeGreaterThan(0.3);
  await page.mouse.up();
  await tower(page).getByRole("button", { name: "Mini vaka" }).click();
  await expect(tower(page).getByRole("heading", { name: "Kayıp Sayfa" })).toBeVisible();
  await expect(stick).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("felsefe ikilemi sonuç ve gerçek kitap verir, masadan sepete eklenir", async ({ page }) => {
  const errors = collectErrors(page);
  await openFloor(page, 4);
  await tower(page).getByRole("button", { name: "Düşünce ikilemi" }).click();
  const panel = tower(page).getByRole("region", { name: "Hangi Düşünce Çizgisine Yakınsın?" });
  await expect(panel.getByRole("heading", { level: 2 })).toBeFocused();
  await panel.getByRole("button", { name: /Elimde olanla/ }).click();
  await panel.getByRole("button", { name: /Sakin ve kısa/ }).click();
  await panel.getByRole("button", { name: /Sade bir düzen/ }).click();
  await expect(panel.getByRole("heading", { name: "Stoacı çizgi" })).toBeVisible();
  const picks = panel.getByRole("region", { name: "Bu çizgiden üç kitap" });
  await expect(picks.getByRole("listitem")).toHaveCount(3);
  await expectAccessible(page);
  await picks.getByRole("button", { name: /Kendime Düşünceler/ }).click();

  const desk = tower(page).getByRole("region", { name: "Kendime Düşünceler" });
  await expect(desk).toContainText("Marcus Aurelius");
  await expect(desk).toContainText("yaklaşık 6,5–7,5 saat");
  await expect(desk.getByRole("link", { name: "Tam ürün sayfasına git" })).toHaveAttribute("href", "/kitap/kendime-dusunceler");
  await expectAccessible(page);
  await desk.getByRole("button", { name: /sepete ekle/i }).click();
  await expect(tower(page).getByRole("link", { name: "Sepet, 1 ürün" })).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(desk).toHaveCount(0);
  await expect(panel).toBeVisible();
  expect(errors).toEqual([]);
});

test("mini vaka: yanlış iddia gerekçesiyle elenir, doğru çözüm dosyayı kapatır", async ({ page }) => {
  await openFloor(page, 3);
  await tower(page).getByRole("button", { name: "Mini vaka" }).click();
  const panel = tower(page).getByRole("region", { name: "Kayıp Sayfa" });
  await expect(panel.getByRole("button", { name: "Dosyayı Kapat" })).toBeDisabled();
  await panel.getByRole("button", { name: "Şemsiyelik" }).click();
  await expect(panel).toContainText("kupkuru");
  await panel.getByRole("radio", { name: /Selin Yurt/ }).check();
  await panel.getByRole("button", { name: "Dosyayı Kapat" }).click();
  await expect(panel).toContainText("Bu iddia tutmuyor.");
  await panel.getByRole("radio", { name: /Kemal Tunalı/ }).check();
  await panel.getByRole("button", { name: "Dosyayı Kapat" }).click();
  await expect(panel).toContainText("Dosya kapandı");
  await expect(panel.getByRole("region", { name: "Masandaki gerçek dosyalar" }).getByRole("button", { name: /Kızıl Dosya/ })).toBeVisible();
  await expectAccessible(page);
});

test("sürpriz paket ancak açılınca kimliğini verir; mühürler yenilemede kalır ve profil açılır", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("ms_pasaport")) localStorage.setItem("ms_pasaport", JSON.stringify({ floors: [1, 2], stamps: ["ikilem"], line: "stoaci" }));
  });
  await openFloor(page, 5);
  await expect(tower(page).getByRole("button", { name: "Kütüphane pasaportu, 2 / 5 mühür" })).toBeVisible();
  const reply = page.waitForResponse(/tur=surpriz/);
  await tower(page).getByRole("button", { name: "Sürpriz kitap" }).click();
  const text = await (await reply).text();
  expect(text).not.toMatch(/title|coverImage|Pinokyo|Alice/);
  const panel = tower(page).getByRole("region", { name: "Kapağa değil, hikâyeye âşık ol" });
  await expect(panel.getByRole("listitem")).toHaveCount(3);
  const first = panel.getByRole("listitem").first();
  await expect(first).toContainText("saat");
  await expectAccessible(page);
  await first.getByRole("button", { name: "Paketi Aç" }).click();
  await expect(first.getByRole("button", { name: /sepete ekle/i })).toBeVisible();
  await expect(first).toContainText("₺");

  await page.reload();
  await expect(tower(page)).toHaveAttribute("data-evre", "inside", SLOW);
  await tower(page).getByRole("button", { name: "Kütüphane pasaportu, 3 / 5 mühür" }).click();
  const passport = tower(page).getByRole("region", { name: "Kütüphane Pasaportu" });
  await expect(passport.getByRole("region", { name: "Okuma profilin" })).toContainText("Olanı sakinlikle karşılayan bir okursunuz.");
  await expect(passport.getByRole("region", { name: "Profiline yakın üç kitap" }).getByRole("listitem")).toHaveCount(3);
  await passport.getByRole("button", { name: "Pasaportu sıfırla" }).click();
  await expect(tower(page).getByRole("button", { name: "Kütüphane pasaportu, 0 / 5 mühür" })).toBeVisible();
});

test("klasik vitrinde kule paketleri indirilmez, sıkı güvenlik politikası sürer", async ({ page }) => {
  const scripts: string[] = [];
  page.on("response", async (response) => {
    if (response.request().resourceType() === "script") scripts.push(await response.text().catch(() => ""));
  });
  await page.context().addCookies([{ name: "ms_vitrin", value: "klasik", url: "http://localhost:3100" }]);
  const response = await page.goto("/", { waitUntil: "networkidle" });
  const policy = response!.headers()["content-security-policy"]!;
  expect(policy).not.toContain("unsafe-eval");
  expect(policy).toMatch(/script-src [^;]*'nonce-/);
  expect(scripts.length).toBeGreaterThan(3);
  expect(scripts.some((text) => /WebGLRenderer|Kayıp Sayfa|ms_pasaport|Canlı görünüm|Yansıma Havuzu/.test(text))).toBe(false);
});
