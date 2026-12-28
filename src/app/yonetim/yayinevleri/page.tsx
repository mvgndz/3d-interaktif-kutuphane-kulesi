import type { Metadata } from "next";
import { TaxonomyManager } from "@/components/admin/taxonomy";
import { AdminHeader, ListToolbar } from "@/components/admin/ui";
import { Pagination } from "@/components/ui/navigation";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listTaxonomy } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Yayınevleri" };

export default async function PublishersPage({ searchParams }: PageProps<"/yonetim/yayinevleri">) {
  await requirePermission("catalog:manage");
  const params = parseListParams(await searchParams);
  const { rows, total, pageCount } = await listTaxonomy("publisher", params);
  return (
    <>
      <AdminHeader title="Yayınevleri">{total} kayıt</AdminHeader>
      <ListToolbar basePath="/yonetim/yayinevleri" params={params} searchLabel="Ada göre ara" />
      <TaxonomyManager kind="publisher" rows={rows} />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/yayinevleri", { ...params, page })} />
    </>
  );
}
