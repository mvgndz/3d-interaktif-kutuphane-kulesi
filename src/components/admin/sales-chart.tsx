"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatPrice, formatPriceRounded } from "@/lib/money";
import type { SalesPoint } from "@/modules/admin/stats";

/** Eksen için yuvarlak üst sınır (kuruş). */
function niceMax(value: number): number {
  const lira = Math.max(value / 100, 100);
  const power = 10 ** Math.floor(Math.log10(lira));
  return ([1, 2, 3, 4, 5, 6, 8, 10].find((step) => step * power >= lira) ?? 10) * power * 100;
}
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });

/** Net satış: tek seri, sıfır tabanlı sütunlar. Aynı veri altta tablo olarak da vardır. */
export function SalesChart({ points, unit }: { points: SalesPoint[]; unit: "day" | "week" }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...points.map((point) => point.revenue)));
  const labelEvery = Math.max(1, Math.ceil(points.length / 5));
  const current = active === null ? undefined : points[active];
  const label = (point: SalesPoint) => (unit === "week" ? `${dayLabel(point.day)} haftası` : dayLabel(point.day));

  return (
    <figure>
      <div className="flex gap-2 text-xs text-muted tabular-nums">
        <div aria-hidden className="flex h-52 shrink-0 flex-col justify-between text-right">
          {[1, 0.5, 0].map((ratio) => <span key={ratio} className="-my-2 leading-4">{formatPriceRounded(max * ratio)}</span>)}
        </div>
        <div className="min-w-0 grow" onPointerLeave={() => setActive(null)}>
          <div className="relative h-52">
            {["top-0", "top-1/2", "top-full"].map((position) => <span key={position} aria-hidden className={cn("absolute inset-x-0 border-t border-line", position)} />)}
            <ul aria-label={unit === "week" ? "Haftalık net satış" : "Günlük net satış"} className="absolute inset-0 flex">
              {points.map((point, index) => (
                <li key={point.day} className="flex min-w-0 grow basis-0">
                  <button
                    type="button"
                    aria-label={`${label(point)}: ${formatPrice(point.revenue)}, ${point.orders} sipariş`}
                    onPointerEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onBlur={() => setActive(null)}
                    className={cn("flex h-full w-full cursor-default items-end justify-center px-px", active === index && "bg-ink/6")}
                  >
                    <span className={cn("block w-full max-w-6 rounded-t-[min(4px,40%)]", active === index ? "bg-brand" : "bg-[#a8621b]")} style={{ height: `${(point.revenue / max) * 100}%` }} />
                  </button>
                </li>
              ))}
            </ul>
            {current && active !== null && (
              <div aria-hidden style={{ left: `${((active + 0.5) / points.length) * 100}%` }} className={cn("pointer-events-none absolute top-0 z-10 rounded-md bg-night px-3 py-2 text-sm whitespace-nowrap text-paper shadow-pop", active > points.length / 2 ? "-ml-2 -translate-x-full" : "ml-2")}>
                <b className="block text-base">{formatPrice(current.revenue)}</b>
                {label(current)}, {current.orders} sipariş
              </div>
            )}
          </div>
          <div aria-hidden className="relative mt-2 h-5">
            {points.map((point, index) => index % labelEvery === 0 && <span key={point.day} style={{ left: `${(index / points.length) * 100}%` }} className="absolute whitespace-nowrap">{dayLabel(point.day)}</span>)}
          </div>
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-9 items-center font-semibold text-brand">Tablo olarak göster</summary>
        <div tabIndex={0} role="region" aria-label="Net satış tablosu" className="max-h-72 max-w-md overflow-y-auto">
          <table className="mt-2 w-full">
            <thead><tr className="border-b border-line text-left"><th scope="col" className="py-1.5 font-semibold">{unit === "week" ? "Hafta" : "Gün"}</th><th scope="col" className="py-1.5 text-right font-semibold">Sipariş</th><th scope="col" className="py-1.5 text-right font-semibold">Net satış</th></tr></thead>
            <tbody>{points.map((point) => <tr key={point.day} className="border-b border-line/60"><td className="py-1.5">{label(point)}</td><td className="py-1.5 text-right tabular-nums">{point.orders}</td><td className="py-1.5 text-right tabular-nums">{formatPrice(point.revenue)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
