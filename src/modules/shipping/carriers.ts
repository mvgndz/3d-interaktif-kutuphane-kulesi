/** Mağazanın çalıştığı kargo firmaları ve herkese açık takip sayfaları. */
export const CARRIERS = {
  yurtici: { label: "Yurtiçi Kargo", url: "https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=" },
  aras: { label: "Aras Kargo", url: "https://kargotakip.araskargo.com.tr/mainpage.aspx?code=" },
  ptt: { label: "PTT Kargo", url: "https://gonderitakip.ptt.gov.tr/Track/Verify?q=" },
  surat: { label: "Sürat Kargo", url: "https://www.suratkargo.com.tr/KargoTakip/?kargotakipno=" },
  hepsijet: { label: "hepsiJET", url: "https://www.hepsijet.com/gonderi-takibi/" },
} as const;

export type CarrierKey = keyof typeof CARRIERS;
export const CARRIER_KEYS = Object.keys(CARRIERS) as [CarrierKey, ...CarrierKey[]];

export const carrierLabel = (key: string | null) => (key && key in CARRIERS ? CARRIERS[key as CarrierKey].label : (key ?? "—"));

export const trackingUrl = (key: string | null, trackingNumber: string | null): string | null =>
  key && trackingNumber && key in CARRIERS ? `${CARRIERS[key as CarrierKey].url}${encodeURIComponent(trackingNumber)}` : null;
