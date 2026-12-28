"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Toast = { message: string; tone: "success" | "danger"; link?: { href: string; label: string } };
const ToastContext = createContext<(toast: Toast) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((next: Toast) => {
    clearTimeout(timer.current);
    setToast({ ...next, key: Date.now() });
    timer.current = setTimeout(() => setToast(null), 6_000);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-60 flex justify-center sm:bottom-6 print:hidden">
        {toast && (
          <div key={toast.key} className={cn("pointer-events-auto flex animate-rise items-center gap-4 rounded-md px-4 py-3 text-[0.95rem] text-white shadow-pop", toast.tone === "success" ? "bg-night" : "bg-wine")}>
            <span>{toast.message}</span>
            {toast.link && <Link href={toast.link.href} onClick={() => setToast(null)} className="font-semibold text-gold underline underline-offset-4">{toast.link.label}</Link>}
            <button type="button" onClick={() => setToast(null)} aria-label="Bildirimi kapat" className="-mr-1 rounded p-1 hover:bg-white/15">
              <X aria-hidden className="size-4" />
            </button>
          </div>
        )}
      </div>
    </ToastContext>
  );
}
