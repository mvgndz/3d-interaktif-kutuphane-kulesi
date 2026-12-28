import { Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { listHref, type ListParams } from "@/modules/admin/list-params";

export function AdminHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-3xl">{title}</h1>{children && <div className="mt-1 text-muted">{children}</div>}</div>
      {action}
    </header>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-card border border-line bg-surface p-5 sm:p-6", className)}>
      {title && <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg">{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

export type Column<Row> = { label: string; cell: (row: Row) => ReactNode; align?: "right"; className?: string };

/** Dar ekranda sayfa değil tablo kayar. */
export function DataTable<Row extends { id: string }>({ caption, columns, rows, empty }: { caption: string; columns: Column<Row>[]; rows: Row[]; empty: string }) {
  if (rows.length === 0) return <p className="rounded-card border border-dashed border-line-strong/50 px-6 py-12 text-center text-muted">{empty}</p>;
  return (
    <div tabIndex={0} role="region" aria-label={caption} className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full text-[0.95rem]">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b border-line bg-sand/60 text-left text-sm">{columns.map((column) => <th key={column.label} scope="col" className={cn("px-4 py-3 font-semibold whitespace-nowrap", column.align === "right" && "text-right")}>{column.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line/70 last:border-0">
              {columns.map((column) => <td key={column.label} className={cn("px-4 py-3 align-middle", column.align === "right" && "text-right tabular-nums", column.className)}>{column.cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ListToolbar({ basePath, params, filters, searchLabel }: { basePath: string; params: ListParams; filters?: { value: string; label: string }[]; searchLabel?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
      {filters && (
        <nav aria-label="Listeyi süz">
          <ul className="flex flex-wrap gap-1.5">
            {filters.map((filter) => {
              const isCurrent = (params.filter ?? "") === filter.value;
              return <li key={filter.value}><Link href={listHref(basePath, { q: params.q, filter: filter.value || undefined })} aria-current={isCurrent ? "true" : undefined} className={cn("inline-flex min-h-9 items-center rounded-md px-3 text-sm font-semibold", isCurrent ? "bg-ink text-paper" : "bg-surface hover:bg-sand")}>{filter.label}</Link></li>;
            })}
          </ul>
        </nav>
      )}
      {searchLabel && (
        <form action={basePath} role="search" className="relative w-full sm:w-80">
          {params.filter && <input type="hidden" name="durum" value={params.filter} />}
          <label htmlFor="yonetim-arama" className="sr-only">{searchLabel}</label>
          <input id="yonetim-arama" key={params.q} name="q" type="search" defaultValue={params.q} placeholder={searchLabel} className="h-10 w-full rounded-md border border-line-strong/60 bg-surface pr-11 pl-3.5 placeholder:text-muted focus:border-brand focus:outline-3 focus:outline-brand/25" />
          <button type="submit" aria-label="Ara" className="absolute top-1 right-1 grid size-8 place-items-center rounded hover:bg-sand"><Search aria-hidden className="size-4.5" /></button>
        </form>
      )}
    </div>
  );
}

export function StatTile({ label, value, delta }: { label: string; value: string; delta?: { text: string; isGood: boolean } | null }) {
  return (
    <div className="rounded-card border border-line bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-[1.7rem] leading-tight font-semibold">{value}</p>
      {delta && <p className={cn("mt-1 text-sm font-medium", delta.isGood ? "text-sage" : "text-wine")}>{delta.text}</p>}
    </div>
  );
}
