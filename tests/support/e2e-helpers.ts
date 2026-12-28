import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Tarayıcı hatalarını (CSP ihlali dâhil) toplar; test sonunda boş olmalıdır. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/status of 404/.test(message.text())) errors.push(message.text());
  });
  return errors;
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`), page.url()).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, page.url()).toBeLessThanOrEqual(0);
}

export async function register(page: Page): Promise<string> {
  const email = `okur-${crypto.randomUUID()}@ornek.test`;
  await page.locator("[name=firstName]").fill("Deniz");
  await page.locator("[name=lastName]").fill("Yılmaz");
  await page.locator("main [name=email]").fill(email);
  await page.locator("[name=password]").fill("uzun-bir-parola-42");
  await page.locator("[name=acceptTerms]").check();
  await page.getByRole("button", { name: "Hesap aç" }).click();
  return email;
}
