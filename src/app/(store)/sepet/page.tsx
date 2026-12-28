import type { Metadata } from "next";
import { CartLine } from "@/components/cart/cart-line";
import { CouponForm } from "@/components/cart/coupon-form";
import { TotalsList } from "@/components/cart/totals";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { formatPrice } from "@/lib/money";
import { getCart } from "@/modules/cart/session";

export const metadata: Metadata = { title: "Sepet", robots: { index: false } };

export default async function CartPage() {
  const cart = await getCart();
  const isBlocked = cart.hasIssues || Boolean(cart.coupon?.error);
  return (
    <div className="container-page pt-10 lg:pt-14">
      <h1 className="mb-8 text-4xl">Sepetiniz</h1>
      {cart.lines.length === 0 ? (
        <EmptyState title="Sepetiniz boş" action={<ButtonLink href="/kitaplar">Kitaplara göz atın</ButtonLink>}>Beğendiğiniz kitapları ekleyin; sepetiniz siz dönene kadar burada kalır.</EmptyState>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
          <ul aria-label="Sepetteki kitaplar" className="border-t border-line">{cart.lines.map((line) => <CartLine key={line.id} line={line} />)}</ul>
          <section aria-labelledby="ozet" className="self-start rounded-card bg-sand p-6 lg:sticky lg:top-34">
            <h2 id="ozet" className="mb-5 text-xl">Sipariş özeti</h2>
            <TotalsList {...cart} couponCode={cart.coupon?.error ? null : cart.coupon?.code} />
            {cart.freeShippingRemaining > 0 && <p className="mt-4 text-sm">Ücretsiz kargo için <b>{formatPrice(cart.freeShippingRemaining)}</b> daha ekleyin.</p>}
            <div className="my-6"><CouponForm coupon={cart.coupon} /></div>
            {isBlocked ? (
              <>
                <Button disabled size="lg" className="w-full">Siparişi tamamla</Button>
                <p className="mt-2 text-sm font-semibold text-wine">Devam etmek için işaretli {cart.hasIssues ? "ürünleri" : "kuponu"} güncelleyin.</p>
              </>
            ) : (
              <ButtonLink href="/odeme" size="lg" className="w-full">Siparişi tamamla</ButtonLink>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
