import { ShoppingBag, UserRound } from "lucide-react";
import Link from "next/link";
import { OpenChatButton } from "@/components/chat/open-chat-button";
import { formatPriceRounded } from "@/lib/money";
import { getCurrentUser } from "@/modules/auth/session";
import { getCartCount } from "@/modules/cart/session";
import { getCategoryTree } from "@/modules/catalog/queries";
import { getShippingPolicy } from "@/modules/shipping/rates";
import { CategoryMenu } from "./category-menu";
import { CATALOG_LINKS } from "./links";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { SearchForm } from "./search-form";

export async function SiteHeader() {
  const [user, cartCount, categories] = await Promise.all([getCurrentUser(), getCartCount(), getCategoryTree()]);
  return (
    <>
      <p className="bg-night px-4 py-1.5 text-center text-sm text-paper">{formatPriceRounded(getShippingPolicy().freeThreshold)} ve üzeri siparişlerde kargo ücretsiz</p>
      <header className="sticky top-0 z-40 border-b border-line bg-paper">
        <div className="container-page flex h-16 items-center gap-2 sm:gap-4 lg:h-18 lg:gap-8">
          <MobileMenu categories={categories} />
          <Logo className="max-[360px]:text-[1.15rem] max-[360px]:[&_svg]:size-6" />
          <SearchForm id="ust-arama" className="hidden max-w-xl grow md:block" />
          <div className="ml-auto flex items-center gap-1">
            <Link href={user ? "/hesabim" : "/giris"} className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 font-semibold hover:bg-sand">
              <UserRound aria-hidden className="size-5.5" />
              {user && <span className="sr-only">Hesabım</span>}
              <span className="max-w-28 truncate max-lg:sr-only">{user ? user.firstName : "Giriş yap"}</span>
            </Link>
            <Link href="/sepet" className="relative flex h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 font-semibold hover:bg-sand">
              <ShoppingBag aria-hidden className="size-5.5" />
              <span className={cartCount > 0 ? "max-lg:sr-only lg:pl-1.5" : "max-lg:sr-only"}>Sepet</span>
              <span className="sr-only">{cartCount > 0 ? `${cartCount} ürün` : "boş"}</span>
              {cartCount > 0 && <span aria-hidden data-testid="sepet-sayisi" className="absolute top-0.5 left-5 grid h-5 min-w-5 place-items-center rounded-full bg-wine px-1 text-xs text-white tabular-nums">{cartCount > 99 ? "99+" : cartCount}</span>}
            </Link>
          </div>
        </div>
        <div className="container-page pb-3 md:hidden"><SearchForm id="mobil-arama" /></div>
        <nav aria-label="Ana menü" className="relative hidden border-t border-line/70 lg:block">
          <div className="container-page flex items-center gap-8">
            <CategoryMenu categories={categories} />
            {CATALOG_LINKS.map((link) => <Link key={link.href} href={link.href} className="flex min-h-11 items-center font-semibold hover:text-brand">{link.label}</Link>)}
            <OpenChatButton className="ml-auto flex min-h-11 items-center gap-2 font-semibold text-brand hover:text-brand-dark">Kitap danışmanına sorun</OpenChatButton>
          </div>
        </nav>
      </header>
    </>
  );
}
