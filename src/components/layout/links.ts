export const CATALOG_LINKS = [
  { href: "/kitaplar", label: "Tüm kitaplar" },
  { href: "/kitaplar?sirala=yeni-eklenen", label: "Yeni gelenler" },
  { href: "/kitaplar?indirim=1", label: "İndirimdekiler" },
  { href: "/yazarlar", label: "Yazarlar" },
] as const;

export const HELP_LINKS = [
  { href: "/bilgi/sss", label: "Sık sorulan sorular" },
  { href: "/bilgi/kargo-ve-teslimat", label: "Kargo ve teslimat" },
  { href: "/bilgi/iade-kosullari", label: "İade koşulları" },
  { href: "/bilgi/iletisim", label: "İletişim" },
] as const;

export const LEGAL_LINKS = [
  { href: "/bilgi/hakkimizda", label: "Hakkımızda" },
  { href: "/bilgi/mesafeli-satis-sozlesmesi", label: "Mesafeli satış sözleşmesi" },
  { href: "/bilgi/on-bilgilendirme", label: "Ön bilgilendirme formu" },
  { href: "/bilgi/kvkk", label: "KVKK aydınlatma metni" },
  { href: "/bilgi/gizlilik", label: "Gizlilik ve çerezler" },
] as const;
