import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogView } from "@/components/catalog/catalog-view";
import { PageHeader } from "@/components/catalog/page-header";
import { JsonLd } from "@/components/ui/json-ld";
import { truncate } from "@/lib/text";
import { absoluteUrl } from "@/lib/url";
import { parseBookFilters } from "@/modules/catalog/filters";
import { listingMetadata } from "@/modules/catalog/metadata";
import { getAuthor } from "@/modules/catalog/queries";

type Props = PageProps<"/yazar/[slug]">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const author = await getAuthor(slug);
  if (!author) return {};
  return listingMetadata(`/yazar/${slug}`, parseBookFilters(await searchParams), { title: `${author.name} kitapları`, description: truncate(author.bio ?? `${author.name} kitapları MasterStore'da.`, 160) });
}

export default async function AuthorPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const author = await getAuthor(slug);
  if (!author) notFound();
  return (
    <div className="container-page">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Person", name: author.name, url: absoluteUrl(`/yazar/${slug}`), ...(author.bio ? { description: author.bio } : {}) }} />
      <PageHeader title={author.name} crumbs={[{ label: "Yazarlar", href: "/yazarlar" }, { label: author.name }]}>{author.bio && <p>{author.bio}</p>}</PageHeader>
      <CatalogView basePath={`/yazar/${slug}`} filters={parseBookFilters(await searchParams)} fixed={{ author: slug }} />
    </div>
  );
}
