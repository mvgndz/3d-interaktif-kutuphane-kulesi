import { SearchForm } from "@/components/layout/search-form";
import { ButtonLink } from "@/components/ui/button";

export default function StoreNotFound() {
  return (
    <div className="container-page pt-16 lg:pt-24">
      <div className="max-w-xl">
        <h1 className="text-4xl leading-tight sm:text-5xl">Bu sayfa rafta yok</h1>
        <p className="mt-4 text-lg text-muted">Adres değişmiş veya kitap satıştan kalkmış olabilir. Aradığınızı buradan bulabilirsiniz:</p>
        <SearchForm id="bulunamadi-arama" className="mt-6" />
        <ButtonLink href="/kitaplar" variant="outline" className="mt-4">Tüm kitapları görün</ButtonLink>
      </div>
    </div>
  );
}
