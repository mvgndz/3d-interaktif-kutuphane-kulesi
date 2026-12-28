import "server-only";
import type { ReviewStatus } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import { AppError } from "@/lib/errors";

export const listApprovedReviews = (bookId: string, take = 20) =>
  db.review.findMany({
    where: { bookId, status: "APPROVED" },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, rating: true, body: true, createdAt: true, isVerifiedPurchase: true, user: { select: { firstName: true, lastName: true } } },
  });

export const getOwnReview = (bookId: string, userId: string) => db.review.findUnique({ where: { bookId_userId: { bookId, userId } } });

/** Yorum metni değişince yeniden onaya düşer. */
export async function submitReview(userId: string, bookId: string, input: { rating: number; body: string }) {
  const book = await db.book.findFirst({ where: { id: bookId, isActive: true }, select: { id: true } });
  if (!book) throw new AppError("NOT_FOUND", "Kitap bulunamadı.");
  const purchased = await db.orderItem.count({ where: { bookId, order: { userId, status: { in: ["PAID", "PREPARING", "SHIPPED", "DELIVERED"] } } } });
  await db.$transaction(async (tx) => {
    await tx.review.upsert({
      where: { bookId_userId: { bookId, userId } },
      create: { bookId, userId, ...input, isVerifiedPurchase: purchased > 0 },
      update: { ...input, isVerifiedPurchase: purchased > 0, status: "PENDING" },
    });
    await refreshRating(tx, bookId);
  });
}

async function refreshRating(tx: Tx, bookId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Book" WHERE "id" = ${bookId} FOR UPDATE`;
  const { _avg, _count } = await tx.review.aggregate({ where: { bookId, status: "APPROVED" }, _avg: { rating: true }, _count: true });
  await tx.book.update({ where: { id: bookId }, data: { ratingAverage: _avg.rating ?? 0, ratingCount: _count } });
}

export async function moderateReview(reviewId: string, status: ReviewStatus): Promise<void> {
  await db.$transaction(async (tx) => {
    const review = await tx.review.findUnique({ where: { id: reviewId } });
    if (!review) throw new AppError("NOT_FOUND", "Yorum bulunamadı.");
    await tx.review.update({ where: { id: reviewId }, data: { status } });
    await refreshRating(tx, review.bookId);
  });
}
