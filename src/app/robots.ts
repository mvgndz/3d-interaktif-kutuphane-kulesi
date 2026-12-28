import type { MetadataRoute } from "next";
import { getEnv } from "@/lib/env";
import { absoluteUrl } from "@/lib/url";

export const dynamic = "force-dynamic";

/** Yalnızca canlı alan adı dizine açılır; http veya deneme adresleri kapalı kalır. */
export default function robots(): MetadataRoute.Robots {
  if (!getEnv().APP_URL.startsWith("https://")) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/yonetim", "/hesabim", "/sepet", "/odeme", "/api/", "/giris", "/kayit", "/sifre", "/eposta-dogrula", "/bulten/"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
