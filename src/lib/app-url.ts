type Source = Record<string, string | undefined>;

/**
 * Sitenin dışarıdan görünen adresi. Yazılmışsa APP_URL geçerlidir; Vercel'de yazılmamışsa projenin
 * kendi alan adı, önizleme yayınlarında dalın adresi kullanılır. Böylece ilk yayın ayar istemeden açılır.
 */
export function resolveAppUrl(source: Source = process.env): string {
  if (source.APP_URL) return source.APP_URL;
  const host = source.VERCEL_ENV === "production" ? source.VERCEL_PROJECT_PRODUCTION_URL : (source.VERCEL_BRANCH_URL ?? source.VERCEL_URL);
  return host ? `https://${host}` : "http://localhost:3000";
}

/**
 * Site arama motorlarına açılsın mı? Yalnızca gerçek alan adı APP_URL ile bildirildiğinde ve yayın
 * önizleme değilken. Örnek katalogla açılan "...vercel.app" adresi dizine girmez.
 */
export const isPublicSite = (source: Source = process.env): boolean =>
  Boolean(source.APP_URL?.startsWith("https://")) && (source.VERCEL_ENV === undefined || source.VERCEL_ENV === "production");
