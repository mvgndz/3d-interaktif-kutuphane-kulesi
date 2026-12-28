import type { Metadata } from "next";
import { OrderTable } from "@/components/admin/order-table";
import { AdminHeader, ListToolbar } from "@/components/admin/ui";
import { Pagination } from "@/components/ui/navigation";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listOrders } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";
import { ORDER_STATUS_LABELS } from "@/modules/orders/status";

export const metadata: Metadata = { title: "Siparişler" };
const FILTERS = [{ value: "", label: "Tümü" }, { value: "UYARI", label: "İnceleme bekleyen" }, { value: "IADE", label: "İadesi belirsiz" }, ...Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => ({ value, label }))];

export default async function OrdersPage({ searchParams }: PageProps<"/yonetim/siparisler">) {
  await requirePermission("orders:manage");
  const params = parseListParams(await searchParams);
  const { rows, total, pageCount } = await listOrders(params);
  return (
    <>
      <AdminHeader title="Siparişler">{total} sipariş</AdminHeader>
      <ListToolbar basePath="/yonetim/siparisler" params={params} filters={FILTERS} searchLabel="Sipariş no, e-posta veya ad ara" />
      <OrderTable rows={rows} />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/siparisler", { ...params, page })} />
    </>
  );
}
