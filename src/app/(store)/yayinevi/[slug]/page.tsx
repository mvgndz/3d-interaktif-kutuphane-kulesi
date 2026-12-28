import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogView } from "@/components/catalog/catalog-view";
import { PageHeader } from "@/components/catalog/page-header";
import { truncate } from "@/lib/text";
import { parseBookFilters } from "@/modules/catalog/filters";
import { listingMetadata } from "@/modules/catalog/metadata";
import { getPublisher } from "@/modules/catalog/queries";

type Props = PageProps<"/yayinevi/[slug]">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const publisher = await getPublisher(slug);
  if (!publisher) return {};
  return listingMetadata(`/yayinevi/${slug}`, parseBookFilters(await searchParams), { title: `${publisher.name} kitapları`, description: truncate(publisher.description ?? `${publisher.name} kitapları MasterStore'da.`, 160) });
}

export default async function PublisherPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const publisher = await getPublisher(slug);
  if (!publisher) notFound();
  return (
    <div className="container-page">
      <PageHeader title={publisher.name} crumbs={[{ label: "Kitaplar", href: "/kitaplar" }, { label: publisher.name }]}>{publisher.description && <p>{publisher.description}</p>}</PageHeader>
      <CatalogView basePath={`/yayinevi/${slug}`} filters={parseBookFilters(await searchParams)} fixed={{ publisher: slug }} />
    </div>
  );
}
