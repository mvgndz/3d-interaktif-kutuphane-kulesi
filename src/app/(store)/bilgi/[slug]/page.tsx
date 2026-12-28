import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/catalog/page-header";
import { Alert } from "@/components/ui/feedback";
import { CONTENT_PAGES } from "@/content/pages";
import { getSeller } from "@/content/seller";

type Props = PageProps<"/bilgi/[slug]">;
const findPage = (slug: string) => (Object.hasOwn(CONTENT_PAGES, slug) ? CONTENT_PAGES[slug] : undefined);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = findPage(slug);
  return page ? { title: page.title, description: page.description, alternates: { canonical: `/bilgi/${slug}` } } : {};
}

export default async function ContentPage({ params }: Props) {
  const page = findPage((await params).slug);
  if (!page) notFound();
  const Body = page.body;
  return (
    <div className="container-page">
      <PageHeader title={page.title} crumbs={[{ label: page.title }]} />
      {page.showsSeller && !getSeller().isComplete && <Alert tone="warning" className="mb-8 max-w-[68ch]" title="Satıcı bilgileri eksik">Mağaza satışa açılmadan önce satıcı unvanı, adresi, telefonu ve e-postası girilmeli.</Alert>}
      <div className="prose-page"><Body /></div>
    </div>
  );
}
