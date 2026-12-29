import type { MetadataRoute } from "next";
import { isPublicSite } from "@/lib/app-url";
import { absoluteUrl } from "@/lib/url";

export const dynamic = "force-dynamic";

/** Yalnızca canlı alan adı dizine açılır; http veya deneme adresleri kapalı kalır. */
export default function robots(): MetadataRoute.Robots {
  if (!isPublicSite()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/yonetim", "/hesabim", "/sepet", "/odeme", "/api/", "/giris", "/kayit", "/sifre", "/eposta-dogrula", "/bulten/"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
