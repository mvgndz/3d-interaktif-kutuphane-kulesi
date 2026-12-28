import type { Metadata } from "next";
import Link from "next/link";
import { UserAccessForm } from "@/components/admin/store-forms";
import { AdminHeader, DataTable, ListToolbar } from "@/components/admin/ui";
import { Pagination } from "@/components/ui/navigation";
import { formatShortDate } from "@/lib/dates";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listUsers } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";
import { ROLE_LABELS } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Kullanıcılar" };

export default async function UsersPage({ searchParams }: PageProps<"/yonetim/kullanicilar">) {
  const admin = await requirePermission("users:manage");
  const params = parseListParams(await searchParams);
  const { rows, total, pageCount } = await listUsers(params);
  return (
    <>
      <AdminHeader title="Kullanıcılar">{total} kullanıcı</AdminHeader>
      <ListToolbar basePath="/yonetim/kullanicilar" params={params} filters={[{ value: "", label: "Tümü" }, ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })), { value: "KAPALI", label: "Kapalı hesaplar" }]} searchLabel="Ad veya e-posta ara" />
      <DataTable
        caption="Kullanıcılar"
        empty="Bu ölçütlere uyan kullanıcı yok."
        rows={rows}
        columns={[
          { label: "Kullanıcı", cell: (user) => <><b className="font-semibold">{user.firstName} {user.lastName}</b><span className="block text-sm text-muted">{user.email}{!user.emailVerifiedAt && " (doğrulanmamış)"}</span></> },
          { label: "Kayıt", className: "whitespace-nowrap", cell: (user) => formatShortDate(user.createdAt) },
          { label: "Sipariş", align: "right", cell: (user) => user._count.orders > 0 ? <Link className="link" href={`/yonetim/siparisler?q=${encodeURIComponent(user.email)}`}>{user._count.orders}</Link> : 0 },
          { label: "Rol ve hesap", className: "min-w-[26rem]", cell: (user) => user.id === admin.id ? <span className="text-muted">{ROLE_LABELS[user.role]} (siz)</span> : <UserAccessForm key={`${user.role}-${user.isActive}`} user={{ id: user.id, name: `${user.firstName} ${user.lastName}`, role: user.role, isActive: user.isActive }} /> },
        ]}
      />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/kullanicilar", { ...params, page })} />
    </>
  );
}
