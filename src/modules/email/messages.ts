import "server-only";
import { formatPrice } from "@/lib/money";
import { absoluteUrl } from "@/lib/url";
import { carrierLabel, trackingUrl } from "@/modules/shipping/carriers";
import { renderMail, type MailBlock } from "./template";
import { sendMail } from "./transport";

type Recipient = { email: string; firstName: string };

const send = (to: string, subject: string, title: string, blocks: MailBlock[]) =>
  sendMail({ to, subject, ...renderMail(title, blocks) });

export const sendVerificationEmail = (user: Recipient, token: string) =>
  send(user.email, "E-posta adresinizi doğrulayın", `Merhaba ${user.firstName}, hoş geldiniz`, [
    { type: "text", value: "Hesabınızı kullanmaya başladınız bile. Sipariş bildirimlerinin size ulaştığından emin olmak için e-posta adresinizi doğrulayın." },
    { type: "button", label: "E-postamı doğrula", url: absoluteUrl(`/eposta-dogrula?jeton=${token}`) },
    { type: "text", value: "Bağlantı 48 saat geçerlidir. Bu hesabı siz açmadıysanız bu iletiyi dikkate almayın." },
  ]);

export const sendPasswordResetEmail = (user: Recipient, token: string) =>
  send(user.email, "Parola sıfırlama bağlantınız", "Parolanızı sıfırlayın", [
    { type: "text", value: `Merhaba ${user.firstName}, hesabınız için parola sıfırlama isteği aldık.` },
    { type: "button", label: "Yeni parola belirle", url: absoluteUrl(`/sifre-sifirla?jeton=${token}`) },
    { type: "text", value: "Bağlantı 1 saat geçerlidir ve bir kez kullanılabilir. İsteği siz yapmadıysanız parolanız değişmeden kalır." },
  ]);

export const sendNewsletterConfirmation = (email: string, token: string) =>
  send(email, "Bülten aboneliğinizi onaylayın", "Son bir adım kaldı", [
    { type: "text", value: "Yeni gelenler ve indirimler için bültenimize katılmak istediğinizi onaylayın." },
    { type: "button", label: "Aboneliğimi onayla", url: absoluteUrl(`/bulten/onayla?jeton=${token}`) },
    { type: "text", value: `Abone olmak istemediyseniz bir şey yapmanız gerekmez. Ayrılmak için: ${absoluteUrl(`/bulten/ayril?jeton=${token}`)}` },
  ]);

type OrderMail = {
  number: string;
  contactEmail: string;
  shipFullName: string;
  subtotal: number;
  discountTotal: number;
  shippingFee: number;
  total: number;
  items: { title: string; quantity: number; unitPrice: number }[];
};

const orderRows = (order: OrderMail): [string, string][] => [
  ...order.items.map((item): [string, string] => [`${item.title} × ${item.quantity}`, formatPrice(item.unitPrice * item.quantity)]),
  ...(order.discountTotal > 0 ? [["İndirim", `−${formatPrice(order.discountTotal)}`] as [string, string]] : []),
  ["Kargo", order.shippingFee === 0 ? "Ücretsiz" : formatPrice(order.shippingFee)],
  ["Toplam", formatPrice(order.total)],
];

const orderUrl = (number: string) => absoluteUrl(`/hesabim/siparisler/${number}`);

export const sendBankTransferInstructions = (order: OrderMail, bank: { name: string | undefined; holder: string; iban: string }, deadline: string) =>
  send(order.contactEmail, `${order.number} numaralı siparişiniz havale bekliyor`, "Siparişinizi ayırdık", [
    { type: "text", value: `Merhaba ${order.shipFullName}, kitaplarınız ${deadline} tarihine kadar sizin için ayrıldı. Havaleniz hesabımıza geçince hazırlamaya başlarız.` },
    { type: "rows", rows: [["Banka", bank.name ?? "—"], ["Alıcı", bank.holder], ["IBAN", bank.iban], ["Açıklama", order.number], ["Tutar", formatPrice(order.total)]] },
    { type: "rows", rows: orderRows(order) },
    { type: "button", label: "Siparişi görüntüle", url: orderUrl(order.number) },
  ]);

export const sendOrderConfirmation = (order: OrderMail) =>
  send(order.contactEmail, `${order.number} numaralı siparişiniz onaylandı`, "Ödemenizi aldık", [
    { type: "text", value: `Merhaba ${order.shipFullName}, siparişiniz onaylandı. Kargoya verdiğimizde takip numarasını göndereceğiz.` },
    { type: "rows", rows: orderRows(order) },
    { type: "button", label: "Siparişi görüntüle", url: orderUrl(order.number) },
  ]);

export const sendShipmentNotice = (order: Pick<OrderMail, "number" | "contactEmail" | "shipFullName">, carrier: string, trackingNumber: string) => {
  const url = trackingUrl(carrier, trackingNumber);
  return send(order.contactEmail, `${order.number} numaralı siparişiniz yola çıktı`, "Kitaplarınız yolda", [
    { type: "text", value: `Merhaba ${order.shipFullName}, siparişinizi kargoya verdik.` },
    { type: "rows", rows: [["Kargo firması", carrierLabel(carrier)], ["Takip numarası", trackingNumber]] },
    url ? { type: "button", label: "Kargomu takip et", url } : { type: "button", label: "Siparişi görüntüle", url: orderUrl(order.number) },
  ]);
};

export const sendOrderCancelled = (order: Pick<OrderMail, "number" | "contactEmail" | "shipFullName">, reason: string) =>
  send(order.contactEmail, `${order.number} numaralı siparişiniz iptal edildi`, "Siparişiniz iptal edildi", [
    { type: "text", value: `Merhaba ${order.shipFullName}, siparişiniz iptal edildi. Neden: ${reason}` },
    { type: "button", label: "Kitaplara göz at", url: absoluteUrl("/kitaplar") },
  ]);

export const sendRefundNotice = (order: Pick<OrderMail, "number" | "contactEmail" | "shipFullName">, amount: number) =>
  send(order.contactEmail, `${order.number} numaralı siparişiniz için iade`, "İadeniz işleme alındı", [
    { type: "text", value: `Merhaba ${order.shipFullName}, ${formatPrice(amount)} tutarındaki iadeniz yapıldı. Kart iadelerinin hesabınıza yansıması bankanıza göre birkaç iş günü sürebilir.` },
    { type: "button", label: "Siparişi görüntüle", url: orderUrl(order.number) },
  ]);
