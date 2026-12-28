import Link from "next/link";
import { OrderCard } from "@/components/orders/order-card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { requireUser } from "@/modules/auth/guards";
import { listUserOrders } from "@/modules/orders/queries";

export default async function AccountPage() {
  const user = await requireUser();
  const { orders, total } = await listUserOrders(user.id, 1, 3);
  return (
    <>
      <h1 className="text-4xl">Merhaba, {user.firstName}</h1>
      <div className="mt-10 mb-5 flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="text-2xl">Son siparişleriniz</h2>
        {total > orders.length && <Link href="/hesabim/siparisler" className="link">Tümünü görün</Link>}
      </div>
      {orders.length === 0 ? (
        <EmptyState title="Henüz siparişiniz yok" action={<ButtonLink href="/kitaplar">Kitaplara göz atın</ButtonLink>} />
      ) : (
        <ul className="space-y-4">{orders.map((order) => <li key={order.id}><OrderCard order={order} /></li>)}</ul>
      )}
    </>
  );
}
