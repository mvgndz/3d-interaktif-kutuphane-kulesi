import { ButtonLink } from "@/components/ui/button";
import { Stars } from "@/components/ui/stars";
import { formatDate } from "@/lib/dates";
import { getCurrentUser } from "@/modules/auth/session";
import type { BookDetail } from "@/modules/catalog/queries";
import { getOwnReview, listApprovedReviews } from "@/modules/reviews/service";
import { ReviewForm } from "./review-form";

/** Soyadı kısaltılır: tam ad herkese açık sayfada yayımlanmaz. */
const displayName = (user: { firstName: string; lastName: string }) => `${user.firstName} ${user.lastName.charAt(0)}.`;

export async function Reviews({ book }: { book: BookDetail }) {
  const user = await getCurrentUser();
  const [reviews, own] = await Promise.all([listApprovedReviews(book.id), user ? getOwnReview(book.id, user.id) : null]);
  return (
    <section aria-labelledby="yorumlar" className="mt-20 grid gap-x-16 gap-y-10 lg:grid-cols-[1.5fr_1fr]">
      <div>
        <h2 id="yorumlar" className="text-[1.75rem]">Okur yorumları</h2>
        {reviews.length > 0 && <Stars value={book.ratingAverage} count={book.ratingCount} className="mt-2" />}
        {reviews.length === 0 ? (
          <p className="mt-3 text-muted">Bu kitaba henüz yorum yazılmadı.</p>
        ) : (
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {reviews.map((review) => (
              <li key={review.id} className="py-6">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <Stars value={review.rating} />
                  <span className="font-semibold">{displayName(review.user)}</span>
                  <span className="text-sm text-muted">{formatDate(review.createdAt)}{review.isVerifiedPurchase && ", kitabı buradan aldı"}</span>
                </div>
                <p className="mt-2.5 max-w-[68ch] leading-relaxed whitespace-pre-line">{review.body}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="self-start rounded-card bg-sand p-6">
        <h3 className="mb-4 text-xl">{own ? "Yorumunuz" : "Yorum yazın"}</h3>
        {user ? (
          <ReviewForm bookId={book.id} existing={own ? { rating: own.rating, body: own.body, isPending: own.status === "PENDING" } : null} />
        ) : (
          <>
            <p className="mb-4 text-muted">Yorum yazmak için hesabınıza girin.</p>
            <ButtonLink href={`/giris?devam=${encodeURIComponent(`/kitap/${book.slug}`)}`} variant="outline">Giriş yap</ButtonLink>
          </>
        )}
      </div>
    </section>
  );
}
