const FOLD: Record<string, string> = { ı: "i", ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c", â: "a", î: "i", û: "u" };

/** Arama için: Türkçe küçük harfe çevirir, aksanları sadeleştirir, noktalama yerine boşluk koyar. */
export function foldTurkish(input: string): string {
  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/[ışğüöçâîû]/g, (char) => FOLD[char] ?? char)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function slugify(input: string): string {
  return foldTurkish(input).replace(/ /g, "-").slice(0, 96).replace(/-+$/, "");
}

export function truncate(input: string, max: number): string {
  if (input.length <= max) return input;
  const cut = input.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : undefined).trimEnd()}…`;
}
