import type { InventoryReason } from "@/generated/prisma/enums";

export const INVENTORY_REASON_LABELS: Record<InventoryReason, string> = {
  INITIAL: "İlk stok",
  RESTOCK: "Stok girişi",
  CORRECTION: "Düzeltme",
  ORDER_RESERVED: "Sipariş için ayrıldı",
  ORDER_RELEASED: "İptal edilen siparişten döndü",
  RETURNED: "İade edildi",
};
