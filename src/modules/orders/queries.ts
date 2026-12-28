import "server-only";
import { db } from "@/lib/db";

const detailInclude = {
  items: { include: { book: { select: { slug: true, coverColor: true, isActive: true } } } },
  events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { firstName: true, lastName: true, role: true } } } },
  payments: { orderBy: { createdAt: "desc" }, include: { refunds: { orderBy: { createdAt: "desc" } } } },
  shipment: true,
} as const;

export const listUserOrders = async (userId: string, page: number, pageSize = 10) => {
  const [orders, total] = await Promise.all([
    db.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { items: { select: { id: true, title: true, quantity: true, coverImage: true } } },
    }),
    db.order.count({ where: { userId } }),
  ]);
  return { orders, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
};

/** Sahiplik koşulu sorgudadır; başka üyenin sipariş numarası sonuç vermez. */
export const getUserOrder = (userId: string, number: string) => db.order.findFirst({ where: { userId, number }, include: detailInclude });
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getUserOrder>>>;

export const getOrderForAdmin = (number: string) =>
  db.order.findUnique({ where: { number }, include: { ...detailInclude, user: { select: { id: true, firstName: true, lastName: true, email: true } } } });
export type AdminOrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderForAdmin>>>;
