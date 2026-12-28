import type { Metadata } from "next";
import { DiscountControls, NewDiscount } from "@/components/admin/store-forms";
import { AdminHeader } from "@/components/admin/ui";
import { Badge } from "@/components/ui/feedback";
import type { Discount } from "@/generated/prisma/client";
import { DAY, formatShortDate, toIstanbulDay } from "@/lib/dates";
import { formatPrice, toPriceInput } from "@/lib/money";
import { listDiscounts } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "İndirimler" };

const lastDay = (endsAt: Date) => new Date(endsAt.getTime() - DAY);
const worth = (discount: Discount) => (discount.type === "PERCENT" ? `%${discount.value} indirim` : discount.type === "FIXED" ? `${formatPrice(discount.value)} indirim` : "Ücretsiz kargo");

function stateOf(discount: Discount, now: Date) {
  if (!discount.isActive) return <Badge>Kapalı</Badge>;
  if (discount.endsAt && discount.endsAt <= now) return <Badge>Süresi doldu</Badge>;
  if (discount.startsAt && discount.startsAt > now) return <Badge tone="info">Başlamadı</Badge>;
  if (discount.maxUses !== null && discount.usedCount >= discount.maxUses) return <Badge>Sınıra ulaştı</Badge>;
  return <Badge tone="success">Etkin</Badge>;
}

export default async function DiscountsPage() {
  await requirePermission("discounts:manage");
  const discounts = await listDiscounts();
  const now = new Date();
  return (
    <>
      <AdminHeader title="İndirimler">Müşteri kodu sepette yazar. Tutar, siparişte sunucuda yeniden hesaplanır.</AdminHeader>
      <div className="mb-6"><NewDiscount /></div>
      {discounts.length === 0 && <p className="text-muted">Henüz indirim kodu yok.</p>}
      <ul className="divide-y divide-line rounded-card border border-line bg-surface empty:hidden">
        {discounts.map((discount) => (
          <li key={discount.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
            <div className="min-w-60 grow">
              <p className="flex items-center gap-3"><b className="text-lg">{discount.code}</b>{stateOf(discount, now)}</p>
              <p>{worth(discount)}{discount.minSubtotal > 0 && `, en az ${formatPrice(discount.minSubtotal)} sepette`}</p>
              <p className="text-sm text-muted">{discount.usedCount}{discount.maxUses !== null && ` / ${discount.maxUses}`} kez kullanıldı{discount.startsAt && `, ${formatShortDate(discount.startsAt)} tarihinden`}{discount.endsAt && `, ${formatShortDate(lastDay(discount.endsAt))} sonuna kadar`}{discount.description && `. ${discount.description}`}</p>
            </div>
            <DiscountControls
              discount={{
                id: discount.id, code: discount.code, description: discount.description ?? "", type: discount.type, isActive: discount.isActive,
                value: discount.type === "FIXED" ? toPriceInput(discount.value) : String(discount.value),
                minSubtotal: discount.minSubtotal > 0 ? toPriceInput(discount.minSubtotal) : "",
                maxUses: discount.maxUses?.toString() ?? "", perUserLimit: discount.perUserLimit?.toString() ?? "",
                startsOn: discount.startsAt ? toIstanbulDay(discount.startsAt) : "", endsOn: discount.endsAt ? toIstanbulDay(lastDay(discount.endsAt)) : "",
              }}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
