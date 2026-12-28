import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, DataTable, ListToolbar } from "@/components/admin/ui";
import { Badge } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/navigation";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listInventory } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Stok" };

export default async function StockPage({ searchParams }: PageProps<"/yonetim/stok">) {
  await requirePermission("inventory:manage");
  const params = parseListParams(await searchParams);
  const { rows, total, pageCount } = await listInventory(params);
  return (
    <>
      <AdminHeader title="Stok">{total} kitap, en azı önce</AdminHeader>
      <ListToolbar basePath="/yonetim/stok" params={params} filters={[{ value: "", label: "Tümü" }, { value: "azalan", label: "Azalan ve tükenen" }]} searchLabel="Kitap, yazar veya ISBN ara" />
      <DataTable
        caption="Satıştaki kitapların stoğu"
        empty="Bu ölçütlere uyan kitap yok."
        rows={rows.map((row) => ({ ...row, id: row.bookId }))}
        columns={[
          { label: "Kitap", cell: (row) => <><Link href={`/yonetim/kitaplar/${row.book.id}`} className="link font-semibold">{row.book.title}</Link><span className="block text-sm text-muted">{row.book.authors.map(({ author }) => author.name).join(", ")}</span></> },
          { label: "ISBN", className: "tabular-nums", cell: (row) => row.book.isbn ?? "Yok" },
          { label: "Stok", align: "right", cell: (row) => <b>{row.quantity}</b> },
          { label: "Azalan sınırı", align: "right", cell: (row) => row.lowStockThreshold },
          { label: "Durum", cell: (row) => row.quantity === 0 ? <Badge tone="danger">Tükendi</Badge> : row.quantity <= row.lowStockThreshold ? <Badge tone="warning">Azalıyor</Badge> : <Badge tone="success">Yeterli</Badge> },
        ]}
      />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/stok", { ...params, page })} />
    </>
  );
}
