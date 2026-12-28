import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { BookGrid, BookRow } from "@/components/book/book-card";
import { OpenChatButton } from "@/components/chat/open-chat-button";
import { AdviserSection } from "@/components/home/adviser-section";
import { BookShelf } from "@/components/home/book-shelf";
import { CategoryArches } from "@/components/home/category-arches";
import { RankedList } from "@/components/home/ranked-list";
import { Section } from "@/components/home/section";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { JsonLd } from "@/components/ui/json-ld";
import { SITE } from "@/lib/site";
import { absoluteUrl } from "@/lib/url";
import { getCurrentUser } from "@/modules/auth/session";
import { getCartCount } from "@/modules/cart/session";
import { getCategoryShowcase, getHomeSections } from "@/modules/catalog/queries";
import { getTowerFloors } from "@/tower/adapters/queries";
import { MODE_COOKIE, parseMode } from "@/tower/adapters/storefront-mode";
import { TowerGate } from "@/tower/tower-gate";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const getMode = async () => parseMode((await cookies()).get(MODE_COOKIE)?.value);

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: (await getMode()) === "kule" ? "#090f1d" : "#fbf6ec" };
}

export default async function HomePage() {
  const [{ featured, newArrivals, bestsellers, onSale }, categories, floors, cartCount, user, mode] = await Promise.all([
    getHomeSections(), getCategoryShowcase(), getTowerFloors(), getCartCount(), getCurrentUser(), getMode(),
  ]);
  const shelf = [...new Map([...featured, ...newArrivals].map((book) => [book.id, book])).values()].slice(0, 19);
  // Aynı kitap ana sayfada iki kez tanıtılmaz.
  const highlighted = featured.slice(0, 8);
  const shown = new Set(highlighted.map((book) => book.id));
  const discounted = onSale.filter((book) => !shown.has(book.id)).slice(0, 4);
  discounted.forEach((book) => shown.add(book.id));
  const arrivals = newArrivals.filter((book) => !shown.has(book.id)).slice(0, 6);
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "OnlineStore", "@id": absoluteUrl("/#magaza"), name: SITE.name, url: absoluteUrl("/"), description: SITE.description, logo: absoluteUrl("/icon.svg") },
            {
              "@type": "WebSite", name: SITE.name, url: absoluteUrl("/"), inLanguage: "tr",
              potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${absoluteUrl("/kitaplar")}?q={search_term_string}` }, "query-input": "required name=search_term_string" },
            },
          ],
        }}
      />
      <TowerGate initialMode={mode} floors={floors} cartCount={cartCount} isSignedIn={user !== null} />
      <section aria-labelledby="hero-baslik" className="overflow-hidden bg-linear-to-b from-paper to-sand pt-10 lg:pt-16">
        <div className="container-page grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-16">
          <h1 id="hero-baslik" className="text-[2.75rem] leading-[1.04] tracking-[-0.03em] sm:text-6xl lg:text-[5rem]">Sıradaki kitabınız bu rafta</h1>
          <div className="lg:pb-3">
            <p className="max-w-md text-lg leading-relaxed text-muted">Türk ve dünya edebiyatından felsefeye, çocuk kitaplarından polisiyeye özenle seçilmiş bir katalog.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/kitaplar" size="lg">Kitaplara göz atın</ButtonLink>
              <OpenChatButton className={buttonClass({ variant: "outline", size: "lg" })}>Danışmandan öneri alın</OpenChatButton>
            </div>
          </div>
        </div>
        {shelf.length > 0 && <div className="mt-4 lg:mt-8"><BookShelf books={shelf} /></div>}
        <div aria-hidden className="h-12 bg-sand" />
      </section>

      {categories.length > 0 && <Section id="kategoriler" title="Rafların arasında" link={{ href: "/kitaplar", label: "Tüm kitaplar" }}><CategoryArches categories={categories} /></Section>}
      {highlighted.length > 0 && <Section id="one-cikanlar" title="Öne çıkanlar" intro="Bugünlerde rafın önüne koyduğumuz kitaplar."><BookGrid books={highlighted} /></Section>}
      {bestsellers.length > 0 && <Section id="cok-satanlar" title="Çok satanlar" link={{ href: "/kitaplar?sirala=cok-satan", label: "Tümünü görün" }}><RankedList books={bestsellers} /></Section>}
      <AdviserSection />
      {discounted.length > 0 && <Section id="indirimdekiler" title="İndirimdeki kitaplar" intro="Fiyatı düşen ve stokta olan kitaplar." link={{ href: "/kitaplar?indirim=1", label: "Tüm indirimler" }}><BookGrid books={discounted} /></Section>}
      {arrivals.length > 0 && <Section id="yeni-gelenler" title="Yeni gelenler" link={{ href: "/kitaplar?sirala=yeni-eklenen", label: "Tüm yeni gelenler" }}><BookRow books={arrivals} /></Section>}
    </>
  );
}
