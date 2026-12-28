import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { DAY, istanbulDayStart, toIstanbulDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { REVENUE_STATUSES } from "@/modules/orders/status";

/** Bitiş günü dâhil, İstanbul günleri ("2026-01-31"). */
export type DayRange = { from: string; to: string };
const bounds = ({ from, to }: DayRange) => ({ start: istanbulDayStart(from), end: new Date(istanbulDayStart(to).getTime() + DAY) });

export const lastDays = (count: number, now = new Date()): DayRange => ({ from: toIstanbulDay(new Date(now.getTime() - (count - 1) * DAY)), to: toIstanbulDay(now) });
export function previousRange(range: DayRange): DayRange {
  const length = (istanbulDayStart(range.to).getTime() - istanbulDayStart(range.from).getTime()) / DAY + 1;
  const shift = (day: string) => toIstanbulDay(new Date(istanbulDayStart(day).getTime() - length * DAY));
  return { from: shift(range.from), to: shift(range.to) };
}

/**
 * Satış ölçütü: ödemesi doğrulanmış ve tamamı iade edilmemiş siparişler. Net tutar, doğrulanan
 * tahsilattan yapılan iadelerin düşülmesidir. Panel, rapor ve CSV aynı tanımı kullanır.
 */
export const soldOrders = (range: DayRange) => {
  const { start, end } = bounds(range);
  return Prisma.sql`
    SELECT o."id", o."paidAt",
      COALESCE((SELECT sum(p."amount") FROM "Payment" p WHERE p."orderId" = o."id" AND p."confirmedAt" IS NOT NULL), 0)
        - COALESCE((SELECT sum(r."amount") FROM "Payment" p JOIN "Refund" r ON r."paymentId" = p."id" WHERE p."orderId" = o."id" AND r."status" = 'SUCCEEDED'), 0) AS net
    FROM "Order" o
    WHERE o."status"::text IN (${Prisma.join(REVENUE_STATUSES)}) AND o."paidAt" >= ${start} AND o."paidAt" < ${end}`;
};

export type SalesTotals = { revenue: number; orders: number; units: number; average: number };

export async function getSalesTotals(range: DayRange): Promise<SalesTotals> {
  const rows = await db.$queryRaw<{ revenue: number; orders: number; units: number }[]>`
    WITH sold AS (${soldOrders(range)})
    SELECT COALESCE(sum(net), 0)::float8 AS revenue, count(*)::int AS orders,
      COALESCE((SELECT sum(i."quantity") FROM "OrderItem" i WHERE i."orderId" IN (SELECT "id" FROM sold)), 0)::int AS units
    FROM sold`;
  const { revenue, orders, units } = rows[0]!;
  return { revenue, orders, units, average: orders > 0 ? Math.round(revenue / orders) : 0 };
}

export type SalesPoint = { day: string; revenue: number; orders: number };

/** Satış olmayan günler sıfırla döner; grafikte boşluk kalmaz. */
export async function getSalesByDay(range: DayRange): Promise<SalesPoint[]> {
  const rows = await db.$queryRaw<SalesPoint[]>`
    WITH sold AS (${soldOrders(range)})
    SELECT to_char("paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS day, sum(net)::float8 AS revenue, count(*)::int AS orders
    FROM sold GROUP BY 1`;
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const { start, end } = bounds(range);
  const days: SalesPoint[] = [];
  for (let time = start.getTime(); time < end.getTime(); time += DAY) {
    const day = toIstanbulDay(new Date(time));
    days.push(byDay.get(day) ?? { day, revenue: 0, orders: 0 });
  }
  return days;
}

/** Uzun aralıkta günler haftaya toplanır; yüzlerce ince sütun okunmaz. */
export function groupForChart(days: SalesPoint[]): { points: SalesPoint[]; unit: "day" | "week" } {
  if (days.length <= 100) return { points: days, unit: "day" };
  const points: SalesPoint[] = [];
  for (let index = 0; index < days.length; index += 7) {
    const week = days.slice(index, index + 7);
    points.push({ day: week[0]!.day, revenue: week.reduce((sum, day) => sum + day.revenue, 0), orders: week.reduce((sum, day) => sum + day.orders, 0) });
  }
  return { points, unit: "week" };
}

export type SalesRow = { label: string; units: number; revenue: number };

export const getTopBooks = (range: DayRange, limit = 10) => db.$queryRaw<SalesRow[]>`
  WITH sold AS (${soldOrders(range)})
  SELECT i."title" AS label, sum(i."quantity")::int AS units, sum(i."quantity" * i."unitPrice")::float8 AS revenue
  FROM "OrderItem" i JOIN sold ON sold."id" = i."orderId"
  GROUP BY i."bookId", i."title" ORDER BY units DESC, revenue DESC LIMIT ${limit}`;

/** Kitabın birincil kategorisine göre; toplam, kategoriler arasında iki kez sayılmaz. */
export const getSalesByCategory = (range: DayRange) => db.$queryRaw<SalesRow[]>`
  WITH sold AS (${soldOrders(range)})
  SELECT COALESCE(c."name", 'Kategorisiz') AS label, sum(i."quantity")::int AS units, sum(i."quantity" * i."unitPrice")::float8 AS revenue
  FROM "OrderItem" i JOIN sold ON sold."id" = i."orderId"
  LEFT JOIN "BookCategory" bc ON bc."bookId" = i."bookId" AND bc."isPrimary"
  LEFT JOIN "Category" c ON c."id" = bc."categoryId"
  GROUP BY 1 ORDER BY revenue DESC LIMIT 12`;

export async function getAttention() {
  const [flagged, toPrepare, toShip, awaitingTransfer, unclearRefunds, pendingReviews, lowStock] = await Promise.all([
    db.order.count({ where: { attentionNote: { not: null } } }),
    db.order.count({ where: { status: "PAID" } }),
    db.order.count({ where: { status: "PREPARING" } }),
    db.order.count({ where: { status: "PENDING_PAYMENT", paymentMethod: "BANK_TRANSFER" } }),
    db.refund.count({ where: { status: "PENDING" } }),
    db.review.count({ where: { status: "PENDING" } }),
    db.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM "Inventory" i JOIN "Book" b ON b."id" = i."bookId" WHERE b."isActive" AND i."quantity" <= i."lowStockThreshold"`,
  ]);
  return { flagged, toPrepare, toShip, awaitingTransfer, unclearRefunds, pendingReviews, lowStock: lowStock[0]?.total ?? 0 };
}

export async function getChatStats(range: DayRange) {
  const { start, end } = bounds(range);
  const where = { createdAt: { gte: start, lt: end } };
  const [groups, errors] = await Promise.all([
    db.chatUsage.groupBy({ by: ["outcome"], where, _count: true, _sum: { inputTokens: true, outputTokens: true }, _avg: { latencyMs: true } }),
    db.chatUsage.groupBy({ by: ["errorCode"], where: { ...where, errorCode: { not: null } }, _count: true, orderBy: { _count: { errorCode: "desc" } } }),
  ]);
  return {
    outcomes: groups.map((group) => ({ outcome: group.outcome, count: group._count, inputTokens: group._sum.inputTokens ?? 0, outputTokens: group._sum.outputTokens ?? 0, latency: Math.round(group._avg.latencyMs ?? 0) })),
    errors: errors.map((error) => ({ code: error.errorCode!, count: error._count })),
  };
}

export type SalesExportRow = { number: string; paidAt: Date; method: string; status: string; subtotal: number; discount: number; shipping: number; total: number; net: number; units: number };

export const getSalesExport = (range: DayRange) => db.$queryRaw<SalesExportRow[]>`
  WITH sold AS (${soldOrders(range)})
  SELECT o."number", o."paidAt", o."paymentMethod"::text AS method, o."status"::text AS status, o."subtotal", o."discountTotal" AS discount, o."shippingFee" AS shipping, o."total",
    sold.net::float8 AS net, (SELECT sum(i."quantity") FROM "OrderItem" i WHERE i."orderId" = o."id")::int AS units
  FROM sold JOIN "Order" o ON o."id" = sold."id" ORDER BY o."paidAt"`;
