import Link from "next/link";
import { getEnv } from "@/lib/env";
import { SITE } from "@/lib/site";
import { getCategoryTree } from "@/modules/catalog/queries";
import { HELP_LINKS, LEGAL_LINKS } from "./links";
import { LogoMark } from "./logo";
import { NewsletterForm } from "./newsletter-form";

function LinkColumn({ title, links }: { title: string; links: readonly { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="font-sans text-base font-semibold text-gold">{title}</h2>
      <ul className="mt-2">
        {links.map((link) => <li key={link.href}><Link href={link.href} className="inline-flex min-h-9 items-center text-paper/85 hover:text-white hover:underline">{link.label}</Link></li>)}
      </ul>
    </div>
  );
}

export async function SiteFooter() {
  const [categories, env] = [await getCategoryTree(), getEnv()];
  const seller = [env.SELLER_NAME, env.SELLER_ADDRESS, env.SELLER_PHONE, env.SELLER_EMAIL].filter(Boolean);
  return (
    <footer className="mt-24 bg-night text-paper print:hidden">
      <div className="container-page grid gap-8 border-b border-white/15 py-12 md:grid-cols-2 md:items-center lg:py-14">
        <div>
          <h2 className="text-[1.7rem] leading-tight">Yeni gelenlerden haberdar olun</h2>
          <p className="mt-2 max-w-md text-paper/80">Rafa giren kitapları ve indirimleri e-postayla yazarız. İstediğiniz an ayrılabilirsiniz.</p>
        </div>
        <NewsletterForm />
      </div>
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
        <div className="max-w-xs">
          <p className="flex items-center gap-2 font-serif text-xl font-semibold"><LogoMark className="size-7" />{SITE.name}</p>
          <p className="mt-3 leading-relaxed text-paper/80">{SITE.tagline}.</p>
          {seller.length > 0 && <address className="mt-4 text-sm leading-relaxed text-paper/80 not-italic">{seller.map((line) => <span key={line} className="block">{line}</span>)}</address>}
        </div>
        <LinkColumn title="Kategoriler" links={categories.map((category) => ({ href: `/kategori/${category.slug}`, label: category.name }))} />
        <LinkColumn title="Yardım" links={HELP_LINKS} />
        <LinkColumn title="Kurumsal" links={LEGAL_LINKS} />
      </div>
      <p className="container-page border-t border-white/15 py-5 text-sm text-paper/70">© {new Date().getFullYear()} {SITE.name}</p>
    </footer>
  );
}
