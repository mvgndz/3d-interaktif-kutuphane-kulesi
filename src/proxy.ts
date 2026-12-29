import { NextResponse, type NextRequest } from "next/server";
import { resolveAppUrl } from "@/lib/app-url";

function contentSecurityPolicy(nonce: string, isDev: boolean, isHttps: boolean) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // next/image ve raf ölçüleri style özniteliği kullanır; <style> etiketleri nonce ister.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${isDev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    // Ödeme adımı iyzico'nun barındırdığı sayfaya yönlenir.
    "form-action 'self' https://*.iyzipay.com https://*.iyzico.com",
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const appUrl = new URL(resolveAppUrl());
  const host = request.headers.get("host");
  if (host === `www.${appUrl.host}`) {
    return NextResponse.redirect(new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, appUrl), 308);
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development", appUrl.protocol === "https:");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);
  // Giriş sonrası geri dönüş adresi için; istemciden gelen değer her zaman ezilir.
  requestHeaders.set("x-current-path", `${request.nextUrl.pathname}${request.nextUrl.search}`);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [{ source: "/((?!api/|_next/static|_next/image|covers/|media/|icon|apple-icon|manifest.webmanifest|robots.txt|sitemap.xml).*)" }],
};
