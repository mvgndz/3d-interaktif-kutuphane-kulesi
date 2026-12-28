import type { Metadata } from "next";
import { z } from "zod";
import { OrderCard } from "@/components/orders/order-card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/navigation";
import { requireUser } from "@/modules/auth/guards";
import { listUserOrders } from "@/modules/orders/queries";

export const metadata: Metadata = { title: "Siparişlerim" };

export default async function OrdersPage({ searchParams }: PageProps<"/hesabim/siparisler">) {
  const user = await requireUser();
  const page = z.coerce.number().int().min(1).max(1000).catch(1).parse((await searchParams).sayfa);
  const { orders, pageCount } = await listUserOrders(user.id, page);
  return (
    <>
      <h1 className="mb-8 text-4xl">Siparişlerim</h1>
      {orders.length === 0 ? (
        <EmptyState title="Burada sipariş yok" action={<ButtonLink href="/kitaplar">Kitaplara göz atın</ButtonLink>} />
      ) : (
        <ul className="space-y-4">{orders.map((order) => <li key={order.id}><OrderCard order={order} /></li>)}</ul>
      )}
      <Pagination page={page} pageCount={pageCount} hrefFor={(target) => `/hesabim/siparisler?sayfa=${target}`} />
    </>
  );
}
