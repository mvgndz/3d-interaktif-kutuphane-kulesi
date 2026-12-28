import "server-only";
import { randomUUID } from "node:crypto";
import { db, type DbClient } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { MAX_ITEM_QUANTITY } from "@/lib/site";
import { computeTotals, evaluateDiscount, type Totals } from "@/modules/discounts/evaluate";
import { countUserUsage } from "@/modules/discounts/usage";
import { getShippingPolicy } from "@/modules/shipping/rates";

export type CartLine = {
  id: string;
  bookId: string;
  slug: string;
  title: string;
  author: string;
  coverImage: string | null;
  coverColor: string;
  unitPrice: number;
  listPrice: number | null;
  quantity: number;
  stock: number;
  lineTotal: number;
  /** Sipariş vermeyi engelleyen sorun. */
  issue: string | null;
};

export type CartView = Totals & {
  id: string | null;
  lines: CartLine[];
  itemCount: number;
  coupon: { code: string; error: string | null } | null;
  freeShippingRemaining: number;
  hasIssues: boolean;
};

const cartInclude = {
  discount: true,
  items: {
    orderBy: { createdAt: "asc" },
    include: { book: { include: { inventory: true, authors: { include: { author: true }, orderBy: { position: "asc" } } } } },
  },
} as const;

export const emptyCart = (): CartView => ({
  id: null, lines: [], itemCount: 0, coupon: null, subtotal: 0, discountTotal: 0, shippingFee: 0, total: 0, freeShippingRemaining: getShippingPolicy().freeThreshold, hasIssues: false,
});

function issueFor(isActive: boolean, stock: number, quantity: number): string | null {
  if (!isActive) return "Bu kitap artık satışta değil.";
  if (stock === 0) return "Tükendi.";
  if (stock < quantity) return `Stokta ${stock} adet kaldı.`;
  return null;
}

/** Fiyat ve stok her zaman veritabanındaki güncel değerden hesaplanır. */
export async function loadCart(cartId: string, client: DbClient = db): Promise<CartView> {
  const cart = await client.cart.findUnique({ where: { id: cartId }, include: cartInclude });
  if (!cart) return emptyCart();
  const lines = cart.items.map(({ id, quantity, book }): CartLine => {
    const stock = book.inventory?.quantity ?? 0;
    return {
      id, quantity, stock,
      bookId: book.id, slug: book.slug, title: book.title,
      author: book.authors.map(({ author }) => author.name).join(", "),
      coverImage: book.coverImage, coverColor: book.coverColor,
      unitPrice: book.price, listPrice: book.listPrice,
      lineTotal: book.price * quantity,
      issue: issueFor(book.isActive, stock, quantity),
    };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const policy = getShippingPolicy();
  const discount = cart.discount
    ? evaluateDiscount(cart.discount, { subtotal, userUsage: await countUserUsage(client, cart.discount.id, cart.userId) })
    : null;
  const totals = computeTotals(subtotal, discount, policy);
  return {
    ...totals,
    id: cart.id,
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    coupon: cart.discount ? { code: cart.discount.code, error: discount && !discount.ok ? discount.reason : null } : null,
    freeShippingRemaining: totals.shippingFee === 0 ? 0 : Math.max(0, policy.freeThreshold - (subtotal - totals.discountTotal)),
    hasIssues: lines.some((line) => line.issue !== null),
  };
}

async function availableStock(bookId: string): Promise<number> {
  const book = await db.book.findFirst({ where: { id: bookId, isActive: true }, include: { inventory: true } });
  if (!book) throw new AppError("NOT_FOUND", "Bu kitap artık satışta değil.");
  const stock = book.inventory?.quantity ?? 0;
  if (stock === 0) throw new AppError("OUT_OF_STOCK", "Bu kitap tükendi.");
  return stock;
}

const limitMessage = (limit: number) =>
  limit < MAX_ITEM_QUANTITY ? `Stokta ${limit} adet var; sepetinizde daha fazlası olamaz.` : `Bir kitaptan en fazla ${MAX_ITEM_QUANTITY} adet alabilirsiniz.`;

/** Ekleme ve artırma tek SQL ifadesidir; art arda tıklamalar birbirini ezmez, stok sınırı aşılmaz. */
export async function addToCart(cartId: string, bookId: string, quantity: number): Promise<void> {
  const limit = Math.min(await availableStock(bookId), MAX_ITEM_QUANTITY);
  if (quantity > limit) throw new AppError("OUT_OF_STOCK", limitMessage(limit));
  const id = randomUUID().replaceAll("-", "");
  const affected = await db.$executeRaw`
    INSERT INTO "CartItem" ("id", "cartId", "bookId", "quantity", "updatedAt")
    VALUES (${id}, ${cartId}, ${bookId}, ${quantity}, now())
    ON CONFLICT ("cartId", "bookId") DO UPDATE
      SET "quantity" = "CartItem"."quantity" + EXCLUDED."quantity", "updatedAt" = now()
      WHERE "CartItem"."quantity" + EXCLUDED."quantity" <= ${limit}`;
  if (affected === 0) throw new AppError("OUT_OF_STOCK", limitMessage(limit));
  await db.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } });
}

export async function setCartQuantity(cartId: string, itemId: string, quantity: number): Promise<void> {
  if (quantity === 0) return removeCartItem(cartId, itemId);
  const item = await db.cartItem.findFirst({ where: { id: itemId, cartId } });
  if (!item) throw new AppError("NOT_FOUND", "Bu ürün sepetinizde değil.");
  const limit = Math.min(await availableStock(item.bookId), MAX_ITEM_QUANTITY);
  if (quantity > limit) throw new AppError("OUT_OF_STOCK", limitMessage(limit));
  await db.cartItem.update({ where: { id: item.id }, data: { quantity } });
}

export async function removeCartItem(cartId: string, itemId: string): Promise<void> {
  await db.cartItem.deleteMany({ where: { id: itemId, cartId } });
}

export async function applyCoupon(cartId: string, code: string): Promise<void> {
  const invalid = new AppError("VALIDATION", "Kupon kodu geçersiz.", { field: "code" });
  const discount = await db.discount.findUnique({ where: { code: code.trim().toLocaleUpperCase("en-US") } });
  if (!discount) throw invalid;
  const cart = await db.cart.findUniqueOrThrow({ where: { id: cartId } });
  const { subtotal } = await loadCart(cartId);
  const result = evaluateDiscount(discount, { subtotal, userUsage: await countUserUsage(db, discount.id, cart.userId) });
  if (!result.ok) throw new AppError("VALIDATION", result.reason, { field: "code" });
  await db.cart.update({ where: { id: cartId }, data: { discountId: discount.id } });
}

export const removeCoupon = (cartId: string) => db.cart.update({ where: { id: cartId }, data: { discountId: null } });

export const findUserCart = (userId: string) => db.cart.findUnique({ where: { userId }, select: { id: true } });

/** ON CONFLICT DO NOTHING: iki sekmeden aynı anda gelen ilk ekleme çakışma hatası vermez. */
export async function ensureUserCart(userId: string): Promise<{ id: string }> {
  await db.cart.createMany({ data: { userId }, skipDuplicates: true });
  return db.cart.findUniqueOrThrow({ where: { userId }, select: { id: true } });
}

/** Girişte ziyaretçi sepetini üyenin sepetine taşır; adetler toplanır, stokla sınırlanır. */
export async function mergeCarts(guestTokenHash: string, userId: string): Promise<void> {
  const guest = await db.cart.findUnique({ where: { tokenHash: guestTokenHash }, include: { items: { include: { book: { include: { inventory: true } } } } } });
  if (!guest) return;
  const target = await ensureUserCart(userId);
  await db.$transaction(async (tx) => {
    // Aynı ziyaretçi sepeti iki istekte birleştirilmesin: silmeyi başaran istek devam eder.
    const claimed = await tx.cart.deleteMany({ where: { id: guest.id } });
    if (claimed.count === 0) return;
    for (const item of guest.items) {
      const limit = Math.min(item.book.inventory?.quantity ?? 0, MAX_ITEM_QUANTITY);
      const existing = await tx.cartItem.findUnique({ where: { cartId_bookId: { cartId: target.id, bookId: item.bookId } } });
      const quantity = Math.max(existing?.quantity ?? 0, Math.min((existing?.quantity ?? 0) + item.quantity, Math.max(limit, 1)));
      await tx.cartItem.upsert({
        where: { cartId_bookId: { cartId: target.id, bookId: item.bookId } },
        create: { cartId: target.id, bookId: item.bookId, quantity },
        update: { quantity },
      });
    }
    if (guest.discountId) await tx.cart.updateMany({ where: { id: target.id, discountId: null }, data: { discountId: guest.discountId } });
  });
}
