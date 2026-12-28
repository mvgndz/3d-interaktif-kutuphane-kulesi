import type { Metadata } from "next";
import { AdminHeader, DataTable } from "@/components/admin/ui";
import { Pagination } from "@/components/ui/navigation";
import { formatDateTime } from "@/lib/dates";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listAudit } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "İşlem kayıtları" };

export default async function AuditPage({ searchParams }: PageProps<"/yonetim/kayitlar">) {
  await requirePermission("users:manage");
  const params = parseListParams(await searchParams);
  const { rows, pageCount } = await listAudit(params);
  return (
    <>
      <AdminHeader title="İşlem kayıtları">Panelden yapılan değişiklikler: kim, ne zaman, ne yaptı.</AdminHeader>
      <DataTable
        caption="İşlem kayıtları"
        empty="Henüz kayıt yok."
        rows={rows}
        columns={[
          { label: "Zaman", className: "whitespace-nowrap", cell: (row) => formatDateTime(row.createdAt) },
          { label: "Kişi", cell: (row) => row.actor ? `${row.actor.firstName} ${row.actor.lastName}` : "Silinmiş kullanıcı" },
          { label: "İşlem", className: "font-semibold", cell: (row) => row.action },
          { label: "Ayrıntı", className: "text-sm break-all", cell: (row) => row.details ? JSON.stringify(row.details) : row.entityId },
        ]}
      />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/kayitlar", { page })} />
    </>
  );
}
