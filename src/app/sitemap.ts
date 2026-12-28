import type { MetadataRoute } from "next";
import { CONTENT_PAGES } from "@/content/pages";
import { absoluteUrl } from "@/lib/url";
import { getSitemapEntries } from "@/modules/catalog/queries";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await getSitemapEntries();
  return [
    ...["/", "/kitaplar", "/yazarlar", ...Object.keys(CONTENT_PAGES).map((slug) => `/bilgi/${slug}`)].map((path) => ({ url: absoluteUrl(path) })),
    ...entries.map((entry) => ({ url: absoluteUrl(entry.path), lastModified: entry.updatedAt })),
  ];
}
