"use client";

import { BookOpen, Boxes, ChartColumn, ClipboardList, FolderTree, House, MessageCircleQuestionMark, MessageSquareText, Package, PenLine, Printer, Store, TicketPercent, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { LogoMark } from "@/components/layout/logo";
import type { Permission } from "@/modules/auth/permissions";

type Item = { href: string; label: string; icon: LucideIcon; permission: Permission };
const ITEMS: Item[] = [
  { href: "/yonetim", label: "Genel bakış", icon: House, permission: "dashboard:view" },
  { href: "/yonetim/siparisler", label: "Siparişler", icon: Package, permission: "orders:manage" },
  { href: "/yonetim/kitaplar", label: "Kitaplar", icon: BookOpen, permission: "catalog:manage" },
  { href: "/yonetim/stok", label: "Stok", icon: Boxes, permission: "inventory:manage" },
  { href: "/yonetim/kategoriler", label: "Kategoriler", icon: FolderTree, permission: "catalog:manage" },
  { href: "/yonetim/yazarlar", label: "Yazarlar", icon: PenLine, permission: "catalog:manage" },
  { href: "/yonetim/yayinevleri", label: "Yayınevleri", icon: Printer, permission: "catalog:manage" },
  { href: "/yonetim/yorumlar", label: "Yorumlar", icon: MessageSquareText, permission: "reviews:manage" },
  { href: "/yonetim/indirimler", label: "İndirimler", icon: TicketPercent, permission: "discounts:manage" },
  { href: "/yonetim/kullanicilar", label: "Kullanıcılar", icon: Users, permission: "users:manage" },
  { href: "/yonetim/raporlar", label: "Satış raporu", icon: ChartColumn, permission: "reports:view" },
  { href: "/yonetim/danisman", label: "Danışman kullanımı", icon: MessageCircleQuestionMark, permission: "reports:view" },
  { href: "/yonetim/kayitlar", label: "İşlem kayıtları", icon: ClipboardList, permission: "users:manage" },
];

export function AdminNav({ permissions }: { permissions: Permission[] }) {
  const pathname = usePathname();
  const [isOpen, setOpen] = useState(false);
  const linkClass = "flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.95rem] font-medium";
  return (
    <div className="bg-night text-paper lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto">
      <div className="flex items-center justify-between px-5 py-4">
        <Link href="/yonetim" className="flex items-center gap-2 font-serif text-lg font-semibold"><LogoMark className="size-7" />Yönetim</Link>
        <button type="button" aria-expanded={isOpen} aria-controls="yonetim-menusu" onClick={() => setOpen(!isOpen)} className="min-h-11 rounded-md border border-white/30 px-4 font-semibold lg:hidden">{isOpen ? "Kapat" : "Menü"}</button>
      </div>
      <nav id="yonetim-menusu" aria-label="Yönetim menüsü" className={cn("grow px-3 pb-6", !isOpen && "max-lg:hidden")}>
        <ul className="space-y-0.5">
          {ITEMS.filter((item) => permissions.includes(item.permission)).map(({ href, label, icon: Icon }) => {
            const isCurrent = href === "/yonetim" ? pathname === href : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link href={href} onClick={() => setOpen(false)} aria-current={isCurrent ? "page" : undefined} className={cn(linkClass, isCurrent ? "bg-gold font-semibold text-night" : "text-paper/85 hover:bg-white/10 hover:text-white")}><Icon aria-hidden className="size-5" />{label}</Link>
              </li>
            );
          })}
        </ul>
        <Link href="/" className={cn(linkClass, "mt-6 border-t border-white/15 text-paper/85 hover:text-white")}><Store aria-hidden className="size-5" />Mağazaya dön</Link>
      </nav>
    </div>
  );
}
