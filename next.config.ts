import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Yalnızca Docker imajı için; `npm start` standart çıktıyla çalışır.
  output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
  poweredByHeader: false,
  // Nonce tabanlı CSP her isteğin sunucuda çizilmesini gerektirir; önceden üretilen kabuklar
  // nonce taşıyamaz. Bu yüzden Cache Components kapalıdır, veri unstable_cache ile önbelleklenir.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  images: {
    localPatterns: [{ pathname: "/covers/**", search: "" }, { pathname: "/media/**", search: "" }],
    formats: ["image/avif", "image/webp"],
    imageSizes: [64, 96, 128, 192, 256, 320, 384],
    deviceSizes: [480, 640, 828, 1080, 1440],
    qualities: [75],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }]
            : []),
        ],
      },
      {
        source: "/covers/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
