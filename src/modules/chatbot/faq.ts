import { formatPrice } from "@/lib/money";
import { foldTurkish } from "@/lib/text";
import type { ShippingPolicy } from "@/modules/shipping/rates";
import type { ChatReply } from "./schemas";

type FaqContext = { shipping: ShippingPolicy; card: boolean; bankTransfer: boolean };
type Entry = { pattern: RegExp; reply: (context: FaqContext) => Omit<ChatReply, "books"> };

const ENTRIES: Entry[] = [
  {
    pattern: /\b(iade|geri gonder|degisim|cayma)/,
    reply: () => ({
      answer: "Teslim aldığınız günden itibaren 14 gün içinde cayma hakkınız var. Kitap okunmamış ve yeniden satılabilir durumda olmalı. Hesabınızdaki sipariş sayfasından numaranızı alıp bize yazmanız yeterli.",
      links: [{ label: "İade koşulları", href: "/bilgi/iade-kosullari" }, { label: "İletişim", href: "/bilgi/iletisim" }],
    }),
  },
  {
    pattern: /\b(siparisim|kargom|takip|nerede kaldi|ne zaman gelir)/,
    reply: () => ({
      answer: "Siparişinizin durumunu ve kargo takip numarasını hesabınızdaki Siparişlerim sayfasında görebilirsiniz. Kargoya verildiğinde ayrıca e-posta göndeririz.",
      links: [{ label: "Siparişlerim", href: "/hesabim/siparisler" }],
    }),
  },
  {
    pattern: /\b(kargo|teslimat|gonderim)/,
    reply: ({ shipping }) => ({
      answer: `Kargo ücreti ${formatPrice(shipping.fee)}. ${formatPrice(shipping.freeThreshold)} ve üzeri siparişlerde kargo ücretsizdir. Takip numarasını kargoya verince e-postayla göndeririz.`,
      links: [{ label: "Kargo ve teslimat", href: "/bilgi/kargo-ve-teslimat" }],
    }),
  },
  {
    pattern: /\b(odeme|taksit|kredi karti|havale|eft|kapida)/,
    reply: ({ card, bankTransfer }) => {
      const methods = [card && "banka ve kredi kartı (iyzico güvencesiyle, tek çekim)", bankTransfer && "havale/EFT"].filter(Boolean);
      return {
        answer: methods.length > 0 ? `Şu yöntemlerle ödeyebilirsiniz: ${methods.join(" ve ")}. Kart bilgileriniz bize ulaşmaz ve saklanmaz.` : "Çevrim içi ödeme şu anda kapalı. Kısa süre sonra yeniden deneyin.",
        links: [{ label: "Sıkça sorulan sorular", href: "/bilgi/sss" }],
      };
    },
  },
  {
    pattern: /\b(iletisim|telefon numara|musteri hizmet|destek hatti|canli destek)/,
    reply: () => ({ answer: "Bize ulaşabileceğiniz bilgiler iletişim sayfasında.", links: [{ label: "İletişim", href: "/bilgi/iletisim" }] }),
  },
  {
    pattern: /\b(sifremi|parolami|giris yapam|uye ol|hesap ac)/,
    reply: () => ({
      answer: "Üyelik ücretsiz. Parolanızı unuttuysanız e-postanıza bir sıfırlama bağlantısı gönderebiliriz.",
      links: [{ label: "Üye ol", href: "/kayit" }, { label: "Parolamı unuttum", href: "/sifremi-unuttum" }],
    }),
  },
  {
    pattern: /^(merhaba|selam|selamlar|iyi gunler|iyi aksamlar|gunaydin|hey|mrb|slm)$/,
    reply: () => ({ answer: "Merhaba! Nasıl bir kitap aradığınızı yazın: tür, ruh hali veya bütçe yeterli. Örneğin “200 TL altı sürükleyici bir polisiye”.", links: [] }),
  },
  {
    pattern: /^(cok )?(tesekkur\w*|sag ?ol\w*|eyvallah|tamamdir|tamam)( .{0,12})?$/,
    reply: () => ({ answer: "Rica ederim, iyi okumalar! Başka bir kitap ararsanız buradayım.", links: [] }),
  },
];

/** Öneri istekleri ve kitap konuları modele gitsin; yalnızca kısa mağaza soruları burada yanıtlanır. */
const RECOMMENDATION = /\b(oner|tavsiye|roman|hikaye|oyku|kitabi|kitaplari|okusam|okumak)/;

export function answerFromFaq(message: string, context: FaqContext): ChatReply | null {
  const folded = foldTurkish(message);
  if (folded.split(" ").length > 14 || RECOMMENDATION.test(folded)) return null;
  const entry = ENTRIES.find((item) => item.pattern.test(folded));
  return entry ? { ...entry.reply(context), books: [] } : null;
}
