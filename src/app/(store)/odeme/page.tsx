import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TotalsList } from "@/components/cart/totals";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { isBankTransferConfigured, isIyzicoConfigured, isIyzicoSandbox } from "@/lib/env";
import { formatPrice } from "@/lib/money";
import { listAddresses } from "@/modules/account/service";
import { requireUser } from "@/modules/auth/guards";
import { getCart } from "@/modules/cart/session";

export const metadata: Metadata = { title: "Ödeme", robots: { index: false } };

export default async function CheckoutPage() {
  const user = await requireUser();
  const [cart, addresses] = await Promise.all([getCart(), listAddresses(user.id)]);
  if (cart.lines.length === 0 || cart.hasIssues || cart.coupon?.error) redirect("/sepet");
  const methods = [isIyzicoConfigured() && ("CARD" as const), isBankTransferConfigured() && ("BANK_TRANSFER" as const)].filter((method) => method !== false);
  return (
    <div className="container-page pt-10 lg:pt-14">
      <h1 className="mb-10 text-4xl">Siparişi tamamlayın</h1>
      <CheckoutForm
        addresses={addresses.map(({ id, title, fullName, phone, city, district, line, postalCode, isDefault }) => ({ id, title, fullName, phone, city, district, line, postalCode, isDefault }))}
        defaults={{ fullName: `${user.firstName} ${user.lastName}`, phone: user.phone ?? "" }}
        methods={methods}
        isSandbox={isIyzicoSandbox()}
        idempotencyKey={randomUUID()}
        totals={
          <>
            <h2 className="mb-4 text-xl">{cart.itemCount} ürün</h2>
            <ul className="mb-5 space-y-2 border-b border-line-strong/30 pb-5 text-[0.95rem]">
              {cart.lines.map((line) => <li key={line.id} className="flex justify-between gap-4"><span>{line.title}{line.quantity > 1 && ` × ${line.quantity}`}</span><span className="tabular-nums">{formatPrice(line.lineTotal)}</span></li>)}
            </ul>
            <TotalsList {...cart} couponCode={cart.coupon?.code} />
          </>
        }
      />
    </div>
  );
}
