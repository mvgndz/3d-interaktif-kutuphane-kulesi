import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { absoluteUrl } from "@/lib/url";
import { JsonLd } from "./json-ld";

export type Crumb = { label: string; href?: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const all = [{ label: "Ana sayfa", href: "/" }, ...items];
  return (
    <nav aria-label="Sayfa yolu" className="text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {all.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden>/</span>}
            {item.href && index < all.length - 1 ? <Link href={item.href} className="hover:text-brand hover:underline">{item.label}</Link> : <span aria-current="page" className="text-ink">{item.label}</span>}
          </li>
        ))}
      </ol>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: all.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.label, ...(item.href ? { item: absoluteUrl(item.href) } : {}) })),
        }}
      />
    </nav>
  );
}

/** Kısa sayfa listesi: ilk, son ve geçerli sayfanın komşuları. */
export function pageWindow(page: number, pageCount: number): (number | "…")[] {
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  return pages.flatMap((n, index) => (index > 0 && n - pages[index - 1]! > 1 ? ["…" as const, n] : [n]));
}

export function Pagination({ page, pageCount, hrefFor }: { page: number; pageCount: number; hrefFor: (page: number) => string }) {
  if (pageCount <= 1) return null;
  const item = "grid size-11 place-items-center rounded-md text-[0.95rem] font-semibold transition-colors";
  return (
    <nav aria-label="Sayfalar" className="mt-12 flex items-center justify-center gap-1">
      {page > 1 && <Link href={hrefFor(page - 1)} rel="prev" aria-label="Önceki sayfa" className={cn(item, "hover:bg-sand")}><ChevronLeft aria-hidden className="size-5" /></Link>}
      {pageWindow(page, pageCount).map((entry, index) =>
        entry === "…" ? <span key={`gap-${index}`} className={item}>…</span> : (
          <Link key={entry} href={hrefFor(entry)} aria-label={`Sayfa ${entry}`} aria-current={entry === page ? "page" : undefined} className={cn(item, entry === page ? "bg-ink text-paper" : "hover:bg-sand")}>{entry}</Link>
        ),
      )}
      {page < pageCount && <Link href={hrefFor(page + 1)} rel="next" aria-label="Sonraki sayfa" className={cn(item, "hover:bg-sand")}><ChevronRight aria-hidden className="size-5" /></Link>}
    </nav>
  );
}
