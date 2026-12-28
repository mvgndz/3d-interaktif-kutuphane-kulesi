import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogView } from "@/components/catalog/catalog-view";
import { PageHeader } from "@/components/catalog/page-header";
import { parseBookFilters } from "@/modules/catalog/filters";
import { listingMetadata } from "@/modules/catalog/metadata";
import { getCategory } from "@/modules/catalog/queries";

type Props = PageProps<"/kategori/[slug]">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) return {};
  return listingMetadata(`/kategori/${slug}`, parseBookFilters(await searchParams), {
    title: `${category.name} kitapları`,
    description: category.description ?? `${category.name} kategorisindeki kitaplar, fiyatları ve stok durumu.`,
  });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();
  const crumbs = [...(category.parent ? [{ label: category.parent.name, href: `/kategori/${category.parent.slug}` }] : []), { label: category.name }];
  return (
    <div className="container-page">
      <PageHeader title={category.name} crumbs={crumbs}>
        {category.description && <p>{category.description}</p>}
        {category.children.length > 0 && (
          <nav aria-label="Alt kategoriler" className="mt-4">
            <ul className="flex flex-wrap gap-2 text-base">
              {category.children.map((child) => <li key={child.id}><Link href={`/kategori/${child.slug}`} className="inline-flex min-h-10 items-center rounded-md border border-line-strong/50 bg-surface px-4 font-semibold text-ink hover:border-brand hover:text-brand">{child.name}</Link></li>)}
            </ul>
          </nav>
        )}
      </PageHeader>
      <CatalogView basePath={`/kategori/${slug}`} filters={parseBookFilters(await searchParams)} fixed={{ category: slug }} />
    </div>
  );
}
