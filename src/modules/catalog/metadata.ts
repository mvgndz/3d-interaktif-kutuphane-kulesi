import type { Metadata } from "next";
import { filtersToQuery, type BookFilters } from "./filters";

/** Filtre ve arama birleşimleri dizine girmez; sayfalama kendi kanonik adresini taşır. */
export function listingMetadata(basePath: string, filters: BookFilters, base: { title: string; description: string }): Metadata {
  const { page, ...rest } = filters;
  const isFiltered = filtersToQuery(rest) !== "";
  const canonical = `${basePath}${filtersToQuery({ page })}`;
  const title = page > 1 ? `${base.title}, sayfa ${page}` : base.title;
  return {
    title,
    description: base.description,
    alternates: { canonical },
    robots: isFiltered ? { index: false, follow: true } : undefined,
    openGraph: { title, description: base.description, url: canonical },
  };
}
