import type { Metadata } from "next";
import { TaxonomyManager } from "@/components/admin/taxonomy";
import { AdminHeader, ListToolbar } from "@/components/admin/ui";
import { Pagination } from "@/components/ui/navigation";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listTaxonomy } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Yazarlar" };

export default async function AuthorsPage({ searchParams }: PageProps<"/yonetim/yazarlar">) {
  await requirePermission("catalog:manage");
  const params = parseListParams(await searchParams);
  const { rows, total, pageCount } = await listTaxonomy("author", params);
  return (
    <>
      <AdminHeader title="Yazarlar">{total} kayıt</AdminHeader>
      <ListToolbar basePath="/yonetim/yazarlar" params={params} searchLabel="Ada göre ara" />
      <TaxonomyManager kind="author" rows={rows} />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/yazarlar", { ...params, page })} />
    </>
  );
}
