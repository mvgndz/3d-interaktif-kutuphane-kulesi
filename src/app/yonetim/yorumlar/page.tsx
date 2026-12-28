import type { Metadata } from "next";
import Link from "next/link";
import { ReviewDecision } from "@/components/admin/store-forms";
import { AdminHeader, ListToolbar } from "@/components/admin/ui";
import { Badge } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/navigation";
import { Stars } from "@/components/ui/stars";
import { formatDateTime } from "@/lib/dates";
import { listHref, parseListParams } from "@/modules/admin/list-params";
import { listReviews } from "@/modules/admin/queries";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Yorumlar" };

export default async function ReviewsPage({ searchParams }: PageProps<"/yonetim/yorumlar">) {
  await requirePermission("reviews:manage");
  const params = parseListParams(await searchParams);
  const { rows, total, pageCount } = await listReviews(params);
  return (
    <>
      <AdminHeader title="Yorumlar">{total} yorum. Yorumlar siz yayımlayana kadar mağazada görünmez.</AdminHeader>
      <ListToolbar basePath="/yonetim/yorumlar" params={params} filters={[{ value: "", label: "Onay bekleyen" }, { value: "APPROVED", label: "Yayında" }, { value: "REJECTED", label: "Reddedilen" }]} />
      {rows.length === 0 ? <p className="text-muted">Bu listede yorum yok.</p> : (
        <ul className="space-y-4">
          {rows.map((review) => (
            <li key={review.id} className="rounded-card border border-line bg-surface p-5">
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1"><Stars value={review.rating} /><Link href={`/kitap/${review.book.slug}`} className="link font-semibold">{review.book.title}</Link>{review.isVerifiedPurchase && <Badge tone="success">Satın aldı</Badge>}<span className="text-sm text-muted">{review.user.firstName} {review.user.lastName}, {review.user.email}, {formatDateTime(review.createdAt)}</span></p>
              <p className="my-4 max-w-prose whitespace-pre-line">{review.body}</p>
              <ReviewDecision reviewId={review.id} status={review.status} />
            </li>
          ))}
        </ul>
      )}
      <Pagination page={params.page} pageCount={pageCount} hrefFor={(page) => listHref("/yonetim/yorumlar", { ...params, page })} />
    </>
  );
}
