import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { PRESETS } from "@/modules/admin/range";
import type { DayRange } from "@/modules/admin/stats";

const input = "h-10 rounded-md border border-line-strong/60 bg-surface px-3 focus:border-brand focus:outline-3 focus:outline-brand/25";

export function RangeFilter({ basePath, range }: { basePath: string; range: DayRange & { preset?: number } }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
      <ul className="flex flex-wrap gap-1.5">
        {PRESETS.map((days) => <li key={days}><Link href={`${basePath}?gun=${days}`} aria-current={range.preset === days ? "true" : undefined} className={cn("inline-flex min-h-10 items-center rounded-md px-3 text-sm font-semibold", range.preset === days ? "bg-ink text-paper" : "bg-surface hover:bg-sand")}>{days === 365 ? "Son 1 yıl" : `Son ${days} gün`}</Link></li>)}
      </ul>
      <form action={basePath} className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="aralik-bas">Başlangıç</label>
        <input id="aralik-bas" key={range.from} name="bas" type="date" required defaultValue={range.from} className={input} />
        <label htmlFor="aralik-bitis">Bitiş</label>
        <input id="aralik-bitis" key={`b${range.to}`} name="bitis" type="date" required defaultValue={range.to} className={input} />
        <button type="submit" className={buttonClass({ variant: "outline", size: "sm" })}>Uygula</button>
      </form>
    </div>
  );
}
