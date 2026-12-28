import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/catalog/page-header";
import { EmptyState } from "@/components/ui/feedback";
import { getFacets, type Facet } from "@/modules/catalog/queries";

export const metadata: Metadata = { title: "Yazarlar", description: "MasterStore kataloğunda kitabı bulunan yazarlar, alfabetik sırayla.", alternates: { canonical: "/yazarlar" } };

const collator = new Intl.Collator("tr");

function groupByInitial(authors: Facet[]) {
  const groups = new Map<string, Facet[]>();
  for (const author of authors.toSorted((a, b) => collator.compare(a.name, b.name))) {
    const initial = author.name.charAt(0).toLocaleUpperCase("tr-TR");
    groups.set(initial, [...(groups.get(initial) ?? []), author]);
  }
  return [...groups];
}

export default async function AuthorsPage() {
  const { authors } = await getFacets();
  return (
    <div className="container-page">
      <PageHeader title="Yazarlar" crumbs={[{ label: "Yazarlar" }]} />
      {authors.length === 0 && <EmptyState title="Henüz yazar eklenmedi" />}
      <div className="columns-1 gap-12 sm:columns-2 lg:columns-3">
        {groupByInitial(authors).map(([initial, items]) => (
          <section key={initial} aria-label={`${initial} harfi`} className="mb-8 break-inside-avoid">
            <h2 className="border-b border-line pb-1 text-2xl text-brand">{initial}</h2>
            <ul className="mt-1">
              {items.map((author) => (
                <li key={author.slug}>
                  <Link href={`/yazar/${author.slug}`} className="flex min-h-11 items-center justify-between gap-4 hover:text-brand">
                    <span>{author.name}</span><span className="text-sm text-muted">{author.bookCount} kitap</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
