import type { Metadata } from "next";
import { CatalogView } from "@/components/catalog/catalog-view";
import { PageHeader } from "@/components/catalog/page-header";
import { parseBookFilters, type BookFilters } from "@/modules/catalog/filters";
import { listingMetadata } from "@/modules/catalog/metadata";

type Props = PageProps<"/kitaplar">;

function titleFor(filters: BookFilters) {
  if (filters.q) return `“${filters.q}” araması`;
  if (filters.onSale) return "İndirimdeki kitaplar";
  if (filters.sort === "yeni-eklenen") return "Yeni gelenler";
  if (filters.sort === "cok-satan") return "Çok satanlar";
  return "Tüm kitaplar";
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filters = parseBookFilters(await searchParams);
  return listingMetadata("/kitaplar", filters, { title: titleFor(filters), description: "MasterStore kataloğundaki kitapları kategori, yazar, yayınevi ve fiyata göre filtreleyin." });
}

export default async function BooksPage({ searchParams }: Props) {
  const filters = parseBookFilters(await searchParams);
  const title = titleFor(filters);
  return (
    <div className="container-page">
      <PageHeader title={title} crumbs={[{ label: title }]} />
      <CatalogView basePath="/kitaplar" filters={filters} />
    </div>
  );
}
