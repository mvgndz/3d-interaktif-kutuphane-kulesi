"use client";

import { Button } from "./button";

export function ErrorView({ digest, onRetry }: { digest?: string; onRetry: () => void }) {
  return (
    <div className="container-page py-16 lg:py-24">
      <h1 className="text-4xl leading-tight">Bir şeyler ters gitti</h1>
      <p className="mt-4 max-w-lg text-lg text-muted">Sorun kaydedildi. Sayfayı yeniden deneyin; sürerse bize yazın{digest && <> ve şu kodu ekleyin: <code className="font-semibold text-ink">{digest}</code></>}.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button onClick={onRetry}>Yeniden dene</Button>
        {/* Tam sayfa yenilemesi bozuk istemci durumunu da temizler. */}
        {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination -- tam yenileme bilinçli */}
        <Button variant="outline" onClick={() => window.location.assign("/")}>Ana sayfaya dön</Button>
      </div>
    </div>
  );
}
