import type { Metadata } from "next";
import { TaxonomyManager } from "@/components/admin/taxonomy";
import { AdminHeader, ListToolbar } from "@/components/admin/ui";
import { Pagination } from "@/components/ui/navigation";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listTaxonomy } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Kategoriler" };

export default async function CategoriesPage({ searchParams }: PageProps<"/yonetim/kategoriler">) {
  await requirePermission("catalog:manage");
  const params = parseListParams(await searchParams);
  const { rows, total, pageCount } = await listTaxonomy("category", params);
  return (
    <>
      <AdminHeader title="Kategoriler">{total} kayıt</AdminHeader>
      <ListToolbar basePath="/yonetim/kategoriler" params={params} searchLabel="Ada göre ara" />
      <TaxonomyManager kind="category" rows={rows} />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/kategoriler", { ...params, page })} />
    </>
  );
}
