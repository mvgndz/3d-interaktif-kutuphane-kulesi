"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { logoutAction } from "@/modules/auth/actions";

const LINKS = [
  { href: "/hesabim", label: "Özet" },
  { href: "/hesabim/siparisler", label: "Siparişlerim" },
  { href: "/hesabim/adresler", label: "Adreslerim" },
  { href: "/hesabim/ayarlar", label: "Hesap ayarları" },
];

export function AccountNav({ isStaff }: { isStaff: boolean }) {
  const pathname = usePathname();
  const item = "flex min-h-11 items-center rounded-md px-3 font-semibold whitespace-nowrap";
  return (
    <nav aria-label="Hesap menüsü">
      <ul className="-mx-3 flex flex-wrap gap-1 lg:flex-col">
        {LINKS.map((link) => {
          const isCurrent = link.href === "/hesabim" ? pathname === link.href : pathname.startsWith(link.href);
          return <li key={link.href}><Link href={link.href} aria-current={isCurrent ? "page" : undefined} className={cn(item, isCurrent ? "bg-sand text-brand" : "hover:bg-sand")}>{link.label}</Link></li>;
        })}
        {isStaff && <li><Link href="/yonetim" className={cn(item, "hover:bg-sand")}>Yönetim paneli</Link></li>}
        <li><form action={logoutAction}><button type="submit" className={cn(item, "text-muted hover:bg-sand hover:text-wine")}>Çıkış yap</button></form></li>
      </ul>
    </nav>
  );
}
