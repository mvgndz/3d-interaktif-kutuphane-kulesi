import "server-only";
import { revalidateTag, unstable_cache, updateTag } from "next/cache";

/** Katalog verisi herkese ortaktır; kişisel veri bu önbelleğe girmez. */
export const CATALOG_TAG = "katalog";

/**
 * Next.js önbelleği diske yazar ve yeniden başlatmadan sonra da kullanır. Anahtara süreç başlangıcını
 * eklemek, yedekten dönülen veya komutla değiştirilen veritabanının eski kopyayla sunulmasını önler.
 */
const PROCESS_START = String(Math.round(performance.timeOrigin));

/** Sonuç JSON olarak saklanır: Date alanları metne döneceği için DTO döndüren sorgularla kullanın. */
export function cachedCatalog<Args extends unknown[], Result>(
  name: string,
  query: (...args: Args) => Promise<Result>,
  revalidateSeconds = 300,
) {
  return unstable_cache(query, ["catalog", name, PROCESS_START], { tags: [CATALOG_TAG], revalidate: revalidateSeconds });
}

/** Sunucu eylemlerinde: yönetici yaptığı değişikliği hemen görür. */
export const expireCatalog = () => updateTag(CATALOG_TAG);
/** Rota işleyicilerinde (ödeme bildirimi, zamanlanmış görev). */
export const expireCatalogFromRoute = () => revalidateTag(CATALOG_TAG, { expire: 0 });
