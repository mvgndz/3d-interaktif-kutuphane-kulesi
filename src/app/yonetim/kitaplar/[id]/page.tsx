import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookForm, DeleteBook, type BookFormValues } from "@/components/admin/book-form";
import { StockForm } from "@/components/admin/stock-form";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { BookCover } from "@/components/book/cover";
import { Alert } from "@/components/ui/feedback";
import { formatDateTime } from "@/lib/dates";
import { getBookForEdit, getBookFormOptions } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";
import { INVENTORY_REASON_LABELS } from "@/modules/catalog/labels";

/** Decimal gibi istemciye aktarılamayan alanlar forma gitmez. */
function toFormValues(book: NonNullable<Awaited<ReturnType<typeof getBookForEdit>>>): BookFormValues {
  const { id, title, subtitle, isbn, description, language, translator, pageCount, publishedYear, binding, price, listPrice, publisherId, isActive, isFeatured, coverImage } = book;
  return {
    id, title, subtitle, isbn, description, language, translator, pageCount, publishedYear, binding, price, listPrice, publisherId, isActive, isFeatured, coverImage,
    authorIds: book.authors.map((item) => item.authorId),
    categoryIds: book.categories.map((item) => item.categoryId),
  };
}

export const metadata: Metadata = { title: "Kitabı düzenle" };

export default async function EditBookPage({ params, searchParams }: PageProps<"/yonetim/kitaplar/[id]">) {
  await requirePermission("catalog:manage");
  const [book, options] = await Promise.all([getBookForEdit((await params).id), getBookFormOptions()]);
  if (!book) notFound();
  return (
    <>
      <AdminHeader title={book.title} action={<DeleteBook bookId={book.id} />}>{book.isActive ? <Link href={`/kitap/${book.slug}`} className="link">Mağazada gör</Link> : "Satışa kapalı, mağazada görünmüyor."}</AdminHeader>
      {(await searchParams).durum === "eklendi" && <Alert tone="success" className="mb-6">Kitap eklendi.</Alert>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <BookForm options={options} book={toFormValues(book)} />
        <div className="space-y-6">
          <BookCover book={book} sizes="160px" className="w-40" />
          <Panel title={`Stok: ${book.inventory?.quantity ?? 0}`}><StockForm bookId={book.id} lowStockThreshold={book.inventory?.lowStockThreshold ?? 5} /></Panel>
          <Panel title="Son stok hareketleri">
            {book.movements.length === 0 ? <p className="text-muted">Hareket yok.</p> : (
              <ul className="space-y-3 text-sm">
                {book.movements.map((move) => (
                  <li key={move.id} className="flex gap-3">
                    <b className="w-10 shrink-0 text-right tabular-nums">{move.delta > 0 ? `+${move.delta}` : move.delta}</b>
                    <span>{INVENTORY_REASON_LABELS[move.reason]}{move.order && <> <Link href={`/yonetim/siparisler/${move.order.number}`} className="link">{move.order.number}</Link></>}<span className="block text-muted">{formatDateTime(move.createdAt)}{move.actor && `, ${move.actor.firstName} ${move.actor.lastName}`}{move.note && `: ${move.note}`}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
