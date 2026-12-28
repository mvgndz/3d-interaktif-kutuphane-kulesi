"use client";

import { ErrorView } from "@/components/ui/error-view";
import "./globals.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="tr">
      <body><title>Hata | MasterStore</title><ErrorView digest={error.digest} onRetry={reset} /></body>
    </html>
  );
}
