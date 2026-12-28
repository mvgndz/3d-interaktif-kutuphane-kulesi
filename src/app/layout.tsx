import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree/index.css";
import "@fontsource-variable/literata/index.css";
import "./globals.css";
import { getEnv } from "@/lib/env";
import { SITE } from "@/lib/site";

/**
 * Her sayfa istekte çizilir: nonce tabanlı CSP önceden üretilmiş HTML ile çalışmaz. Böylece derleme
 * de ortam değişkeni veya veritabanı istemez; aynı imaj farklı ortamlarda kullanılabilir.
 */
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(getEnv().APP_URL),
    title: { default: `${SITE.name} | ${SITE.tagline}`, template: `%s | ${SITE.name}` },
    description: SITE.description,
    applicationName: SITE.name,
    formatDetection: { telephone: false },
    openGraph: { siteName: SITE.name, locale: SITE.locale, type: "website" },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = { themeColor: "#fbf6ec", colorScheme: "light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
