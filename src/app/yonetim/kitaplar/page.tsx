import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, DataTable, ListToolbar } from "@/components/admin/ui";
import { BookCover } from "@/components/book/cover";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/navigation";
import { formatPrice } from "@/lib/money";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listBooks } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Kitaplar" };
const FILTERS = [{ value: "", label: "Tümü" }, { value: "satista", label: "Satışta" }, { value: "kapali", label: "Satışa kapalı" }, { value: "tukenen", label: "Tükenen" }];
const NOTICES: Record<string, string> = { silindi: "Kitap silindi.", arsivlendi: "Kitabın siparişleri var; silinmedi, satıştan kaldırıldı." };

export default async function BooksPage({ searchParams }: PageProps<"/yonetim/kitaplar">) {
  await requirePermission("catalog:manage");
  const raw = await searchParams;
  const notice = typeof raw.durum === "string" ? NOTICES[raw.durum] : undefined;
  const params = parseListParams(notice ? {} : raw);
  const { rows, total, pageCount } = await listBooks(params);
  return (
    <>
      <AdminHeader title="Kitaplar" action={<ButtonLink href="/yonetim/kitaplar/yeni">Kitap ekle</ButtonLink>}>{total} kitap</AdminHeader>
      {notice && <Alert tone="success" className="mb-5">{notice}</Alert>}
      <ListToolbar basePath="/yonetim/kitaplar" params={params} filters={FILTERS} searchLabel="Kitap, yazar veya ISBN ara" />
      <DataTable
        caption="Kitaplar"
        empty="Bu ölçütlere uyan kitap yok."
        rows={rows}
        columns={[
          { label: "Kitap", cell: (book) => <span className="flex items-center gap-3"><BookCover book={book} sizes="40px" decorative className="w-10 shrink-0" /><span className="min-w-40"><Link href={`/yonetim/kitaplar/${book.id}`} className="link font-semibold">{book.title}</Link><span className="block text-sm text-muted">{book.authors.map(({ author }) => author.name).join(", ")}</span></span></span> },
          { label: "Yayınevi", cell: (book) => book.publisher.name },
          { label: "Fiyat", align: "right", cell: (book) => formatPrice(book.price) },
          { label: "Stok", align: "right", cell: (book) => book.inventory?.quantity ?? 0 },
          { label: "Durum", cell: (book) => book.isActive ? <Badge tone="success">Satışta</Badge> : <Badge>Kapalı</Badge> },
        ]}
      />
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/kitaplar", { ...params, page })} />
    </>
  );
}
