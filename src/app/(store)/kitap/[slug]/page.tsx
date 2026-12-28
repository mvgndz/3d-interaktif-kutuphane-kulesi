import { MessageCircleQuestionMark, PackageCheck, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/book/add-to-cart";
import { BookRow } from "@/components/book/book-card";
import { BookCover } from "@/components/book/cover";
import { Price } from "@/components/book/price";
import { Reviews } from "@/components/book/reviews";
import { OpenChatButton } from "@/components/chat/open-chat-button";
import { JsonLd } from "@/components/ui/json-ld";
import { Breadcrumbs } from "@/components/ui/navigation";
import { Stars } from "@/components/ui/stars";
import { formatIsbn } from "@/lib/isbn";
import { formatPrice, formatPriceRounded, toDecimalString } from "@/lib/money";
import { truncate } from "@/lib/text";
import { absoluteUrl } from "@/lib/url";
import { authorNames, BINDING_LABELS } from "@/modules/catalog/dto";
import { getBookDetail, getSimilarBooks, type BookDetail } from "@/modules/catalog/queries";
import { getShippingPolicy } from "@/modules/shipping/rates";

type Props = PageProps<"/kitap/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const book = await getBookDetail(slug);
  if (!book) return {};
  const title = `${book.title}, ${authorNames(book)}`;
  const description = truncate(book.description.replace(/\s+/g, " "), 158);
  const images = book.coverImage ? [{ url: book.coverImage, width: 800, height: 1200, alt: `${book.title} kapağı` }] : undefined;
  return { title, description, alternates: { canonical: `/kitap/${slug}` }, openGraph: { title, description, url: `/kitap/${slug}`, type: "book", isbn: book.isbn ?? undefined, authors: book.authors.map((author) => author.name), images } };
}

function structuredData(book: BookDetail) {
  const url = absoluteUrl(`/kitap/${book.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": ["Product", "Book"],
    name: book.title,
    url,
    description: truncate(book.description, 500),
    ...(book.coverImage ? { image: absoluteUrl(book.coverImage) } : {}),
    ...(book.isbn ? { isbn: book.isbn, gtin13: book.isbn } : {}),
    author: book.authors.map((author) => ({ "@type": "Person", name: author.name, url: absoluteUrl(`/yazar/${author.slug}`) })),
    publisher: { "@type": "Organization", name: book.publisher.name },
    inLanguage: book.language === "Türkçe" ? "tr" : book.language,
    ...(book.pageCount ? { numberOfPages: book.pageCount } : {}),
    bookFormat: book.binding === "HARDCOVER" ? "https://schema.org/Hardcover" : "https://schema.org/Paperback",
    ...(book.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: book.ratingAverage, reviewCount: book.ratingCount } } : {}),
    offers: { "@type": "Offer", url, priceCurrency: "TRY", price: toDecimalString(book.price), itemCondition: "https://schema.org/NewCondition", availability: book.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
  };
}

function StockNote({ stock }: { stock: number }) {
  if (stock === 0) return <p className="font-semibold text-wine">Tükendi</p>;
  if (stock <= 5) return <p className="font-semibold text-wine">Son {stock} adet</p>;
  return <p className="font-semibold text-sage">Stokta var</p>;
}

function PurchaseBox({ book }: { book: BookDetail }) {
  const shipping = getShippingPolicy();
  return (
    <div className="mt-7 border-y border-line py-6">
      <Price price={book.price} listPrice={book.listPrice} size="lg" />
      <div className="mt-1.5"><StockNote stock={book.stock} /></div>
      {book.stock > 0 && <AddToCart bookId={book.id} title={book.title} maxQuantity={book.stock} size="lg" className="mt-5 flex flex-wrap items-center gap-4 [&_button]:grow sm:[&_button]:grow-0 sm:[&_button]:px-12" />}
      <ul className="mt-6 space-y-2 text-[0.95rem]">
        <li className="flex items-center gap-2.5"><Truck aria-hidden className="size-5 shrink-0 text-brand" />Kargo {formatPrice(shipping.fee)}, {formatPriceRounded(shipping.freeThreshold)} ve üzeri ücretsiz</li>
        <li className="flex items-center gap-2.5"><PackageCheck aria-hidden className="size-5 shrink-0 text-brand" /><Link href="/bilgi/iade-kosullari" className="link">14 gün içinde iade</Link></li>
        <li><OpenChatButton book={{ slug: book.slug, title: book.title }} className="flex min-h-9 items-center gap-2.5 text-left"><MessageCircleQuestionMark aria-hidden className="size-5 shrink-0 text-brand" /><span className="link">Bu kitabı danışmana sorun</span></OpenChatButton></li>
      </ul>
    </div>
  );
}

function Specs({ book }: { book: BookDetail }) {
  const rows: [string, React.ReactNode][] = [
    ["Yayınevi", <Link key="yayinevi" href={`/yayinevi/${book.publisher.slug}`} className="link">{book.publisher.name}</Link>],
    ["ISBN", book.isbn && formatIsbn(book.isbn)],
    ["Çevirmen", book.translator],
    ["Sayfa", book.pageCount?.toLocaleString("tr-TR")],
    ["Basım yılı", book.publishedYear],
    ["Kapak", BINDING_LABELS[book.binding]],
    ["Dil", book.language],
    ["Kategoriler", book.categories.map((category, index) => <span key={category.slug}>{index > 0 && ", "}<Link href={`/kategori/${category.slug}`} className="link">{category.name}</Link></span>)],
  ];
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows.filter(([, value]) => value).map(([label, value]) => <div key={label} className="grid grid-cols-[8.5rem_1fr] gap-4 py-3"><dt className="text-muted">{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export default async function BookPage({ params }: Props) {
  const { slug } = await params;
  const book = await getBookDetail(slug);
  if (!book) notFound();
  const similar = await getSimilarBooks(book.id, book.categories.map((category) => category.id), book.authors.map((author) => author.slug));
  return (
    <div className="container-page pt-6">
      <JsonLd data={structuredData(book)} />
      <Breadcrumbs items={[...book.breadcrumb.map((item) => ({ label: item.name, href: `/kategori/${item.slug}` })), { label: book.title }]} />
      <article>
        <div className="mt-6 grid gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
          <div className="self-start rounded-card bg-sand px-6 py-10 sm:py-14 md:sticky md:top-34">
            <BookCover book={book} priority sizes="(min-width: 768px) 340px, 60vw" className="mx-auto w-3/5 max-w-85 md:w-3/4" />
          </div>
          <div>
            <h1 className="text-4xl leading-[1.12] sm:text-5xl">{book.title}</h1>
            {book.subtitle && <p className="mt-2 text-xl text-muted">{book.subtitle}</p>}
            <p className="mt-3 text-lg">{book.authors.map((author, index) => <span key={author.slug}>{index > 0 && ", "}<Link href={`/yazar/${author.slug}`} className="link">{author.name}</Link></span>)}</p>
            {book.ratingCount > 0 && <a href="#yorumlar" className="mt-3 inline-block"><Stars value={book.ratingAverage} count={book.ratingCount} /></a>}
            <PurchaseBox book={book} />
            <h2 className="mt-9 mb-3 text-2xl">Kitap hakkında</h2>
            <div className="max-w-[65ch] space-y-4 text-[1.05rem] leading-[1.75]">{book.description.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
            <h2 className="mt-10 mb-3 text-2xl">Künye</h2>
            <Specs book={book} />
            {book.authorDetails.filter((author) => author.bio).map((author) => (
              <section key={author.slug} className="mt-10">
                <h2 className="mb-3 text-2xl">{author.name}</h2>
                <p className="max-w-[65ch] leading-relaxed">{author.bio}</p>
                <Link href={`/yazar/${author.slug}`} className="link mt-2 inline-flex min-h-11 items-center">Yazarın tüm kitapları</Link>
              </section>
            ))}
          </div>
        </div>
        <Reviews book={book} />
      </article>
      {similar.length > 0 && <section aria-labelledby="benzer" className="mt-20"><h2 id="benzer" className="mb-8 text-[1.75rem]">Bunları da sevebilirsiniz</h2><BookRow books={similar} /></section>}
    </div>
  );
}
