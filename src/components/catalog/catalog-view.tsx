import { X } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookGrid } from "@/components/book/book-card";
import { OpenChatButton } from "@/components/chat/open-chat-button";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/navigation";
import { formatPriceRounded, toPriceInput } from "@/lib/money";
import { consumeRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request";
import { filtersToQuery, type BookFilters } from "@/modules/catalog/filters";
import { getCategoryTree, getFacets, type CategoryNode, type Facet } from "@/modules/catalog/queries";
import { searchBooks } from "@/modules/catalog/search";
import { FilterForm, SortSelect } from "./filter-form";

/** Sayfanın kendi konusu (ör. kategori sayfasında kategori): filtre olarak gösterilmez. */
export type FixedFilter = Partial<Pick<BookFilters, "category" | "author" | "publisher">>;
type Props = { basePath: string; filters: BookFilters; fixed?: FixedFilter };
type Facets = { categories: CategoryNode[]; authors: Facet[]; publishers: Facet[] };

function activeFilters(filters: BookFilters, fixed: FixedFilter, facets: Facets) {
  const allCategories = facets.categories.flatMap((parent) => [parent, ...parent.children]);
  const nameOf = (items: { slug: string; name: string }[], slug: string) => items.find((item) => item.slug === slug)?.name ?? slug;
  const without = (patch: Partial<BookFilters>) => ({ ...filters, ...patch, page: 1 });
  return [
    filters.q && { label: `“${filters.q}”`, next: without({ q: undefined }) },
    filters.category && !fixed.category && { label: nameOf(allCategories, filters.category), next: without({ category: undefined }) },
    filters.author && !fixed.author && { label: nameOf(facets.authors, filters.author), next: without({ author: undefined }) },
    filters.publisher && !fixed.publisher && { label: nameOf(facets.publishers, filters.publisher), next: without({ publisher: undefined }) },
    filters.minPrice !== undefined && { label: `En az ${formatPriceRounded(filters.minPrice)}`, next: without({ minPrice: undefined }) },
    filters.maxPrice !== undefined && { label: `En çok ${formatPriceRounded(filters.maxPrice)}`, next: without({ maxPrice: undefined }) },
    filters.inStock && { label: "Stokta olanlar", next: without({ inStock: false }) },
    filters.onSale && { label: "İndirimdekiler", next: without({ onSale: false }) },
  ].filter((item) => !!item);
}

function FilterFields({ filters, fixed, facets }: { filters: BookFilters; fixed: FixedFilter; facets: Facets }) {
  return (
    <>
      {filters.q && <input type="hidden" name="q" value={filters.q} />}
      {!fixed.category && (
        <SelectField label="Kategori" name="kategori" defaultValue={filters.category ?? ""} required={false} hideOptional>
          <option value="">Tüm kategoriler</option>
          {facets.categories.filter((parent) => parent.bookCount > 0).map((parent) => (
            <optgroup key={parent.id} label={parent.name}>
              <option value={parent.slug}>{parent.name}: tümü ({parent.bookCount})</option>
              {parent.children.filter((child) => child.bookCount > 0).map((child) => <option key={child.id} value={child.slug}>{child.name} ({child.bookCount})</option>)}
            </optgroup>
          ))}
        </SelectField>
      )}
      {!fixed.author && (
        <SelectField label="Yazar" name="yazar" defaultValue={filters.author ?? ""} required={false} hideOptional>
          <option value="">Tüm yazarlar</option>
          {facets.authors.map((author) => <option key={author.slug} value={author.slug}>{author.name} ({author.bookCount})</option>)}
        </SelectField>
      )}
      {!fixed.publisher && (
        <SelectField label="Yayınevi" name="yayinevi" defaultValue={filters.publisher ?? ""} required={false} hideOptional>
          <option value="">Tüm yayınevleri</option>
          {facets.publishers.map((publisher) => <option key={publisher.slug} value={publisher.slug}>{publisher.name} ({publisher.bookCount})</option>)}
        </SelectField>
      )}
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Fiyat aralığı (TL)</legend>
        <div className="grid grid-cols-2 gap-2">
          <TextField label="En az" hideLabel name="min" type="text" inputMode="decimal" placeholder="En az" maxLength={9} defaultValue={toPriceInput(filters.minPrice).replace(",00", "")} required={false} />
          <TextField label="En çok" hideLabel name="max" type="text" inputMode="decimal" placeholder="En çok" maxLength={9} defaultValue={toPriceInput(filters.maxPrice).replace(",00", "")} required={false} />
          <Button type="submit" variant="outline" size="sm" className="col-span-2">Fiyatı uygula</Button>
        </div>
      </fieldset>
      <div className="space-y-3">
        <CheckboxField label="Yalnızca stokta olanlar" name="stok" value="1" defaultChecked={filters.inStock} />
        <CheckboxField label="Yalnızca indirimdekiler" name="indirim" value="1" defaultChecked={filters.onSale} />
      </div>
    </>
  );
}

export async function CatalogView({ basePath, filters, fixed = {} }: Props) {
  if (filters.q && !(await consumeRateLimit(RATE_LIMITS.search, await getClientIp())).allowed) {
    return <Alert tone="warning" title="Çok hızlı arama yapıldı">Bir dakika sonra yeniden deneyin.</Alert>;
  }
  const [result, categories, { authors, publishers }] = await Promise.all([searchBooks({ ...filters, ...fixed }), getCategoryTree(), getFacets()]);
  const facets = { categories, authors, publishers };
  const hrefFor = (next: BookFilters) => `${basePath}${filtersToQuery(Object.fromEntries(Object.entries(next).filter(([key]) => !(key in fixed))))}`;
  if (filters.page > result.pageCount) redirect(hrefFor({ ...filters, page: result.pageCount }));
  const active = activeFilters(filters, fixed, facets);

  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[16rem_1fr]">
      <aside aria-label="Filtreler">
        <FilterForm basePath={basePath} activeCount={active.length}>
          <FilterFields key={hrefFor(filters)} filters={filters} fixed={fixed} facets={facets} />
        </FilterForm>
      </aside>
      <div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line pb-4">
          <p role="status" className="font-semibold">{result.total === 0 ? "Sonuç yok" : `${result.total.toLocaleString("tr-TR")} kitap`}</p>
          <SortSelect value={filters.sort} />
        </div>
        {active.length > 0 && (
          <ul aria-label="Uygulanan filtreler" className="mb-6 flex flex-wrap gap-2">
            {active.map((item) => (
              <li key={item.label}>
                <Link href={hrefFor(item.next)} aria-label={`${item.label} filtresini kaldır`} className="inline-flex min-h-9 items-center gap-1.5 rounded bg-sand px-3 text-sm font-semibold hover:bg-line">{item.label}<X aria-hidden className="size-4" /></Link>
              </li>
            ))}
            {active.length > 1 && <li><Link href={basePath} className="link inline-flex min-h-9 items-center px-2 text-sm">Tümünü temizle</Link></li>}
          </ul>
        )}
        {result.isFuzzy && <Alert className="mb-6">Birebir eşleşme yok. Yazımı yakın sonuçları gösteriyoruz.</Alert>}
        {result.total === 0 ? (
          <EmptyState title="Aradığınız kitabı bulamadık" action={<><ButtonLink href="/kitaplar">Tüm kitapları görün</ButtonLink><OpenChatButton className={buttonClass({ variant: "outline" })}>Danışmana sorun</OpenChatButton></>}>
            Yazımı kontrol edin veya filtreleri azaltın. Ne istediğinizi danışmana da anlatabilirsiniz.
          </EmptyState>
        ) : (
          <BookGrid books={result.books} priorityCount={4} headingLevel="h2" />
        )}
        <Pagination page={result.page} pageCount={result.pageCount} hrefFor={(page) => hrefFor({ ...filters, page })} />
      </div>
    </div>
  );
}
