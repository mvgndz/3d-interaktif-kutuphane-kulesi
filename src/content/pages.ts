import type { ComponentType } from "react";
import { About, Contact, Faq, Returns, Shipping } from "./help";
import { DistanceSalesContract, PersonalData, PreInformation, Privacy } from "./legal";

type ContentPage = { title: string; description: string; body: ComponentType; showsSeller?: boolean };

export const CONTENT_PAGES: Record<string, ContentPage> = {
  hakkimizda: { title: "Hakkımızda", description: "MasterStore ve kitap danışmanı hakkında.", body: About },
  iletisim: { title: "İletişim", description: "MasterStore iletişim bilgileri.", body: Contact, showsSeller: true },
  sss: { title: "Sık sorulan sorular", description: "Üyelik, ödeme, sipariş ve kitap danışmanı hakkında sık sorulan sorular.", body: Faq },
  "kargo-ve-teslimat": { title: "Kargo ve teslimat", description: "Kargo ücreti, ücretsiz kargo sınırı ve teslimat süreci.", body: Shipping },
  "iade-kosullari": { title: "İade koşulları", description: "14 gün içinde iade hakkı, iade adımları ve ücret iadesi.", body: Returns },
  "mesafeli-satis-sozlesmesi": { title: "Mesafeli satış sözleşmesi", description: "MasterStore mesafeli satış sözleşmesi.", body: DistanceSalesContract, showsSeller: true },
  "on-bilgilendirme": { title: "Ön bilgilendirme formu", description: "Sipariş öncesi ön bilgilendirme formu.", body: PreInformation, showsSeller: true },
  kvkk: { title: "KVKK aydınlatma metni", description: "Kişisel verilerin korunması hakkında aydınlatma metni.", body: PersonalData, showsSeller: true },
  gizlilik: { title: "Gizlilik ve çerezler", description: "MasterStore'un kullandığı zorunlu çerezler ve ödeme güvenliği.", body: Privacy },
};
