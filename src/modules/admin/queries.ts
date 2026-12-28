import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ReviewStatus, Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { foldTurkish } from "@/lib/text";
import { bookCardInclude } from "@/modules/catalog/dto";
import { ADMIN_PAGE_SIZE, type ListParams } from "./list-params";

const paging = (page: number) => ({ skip: (page - 1) * ADMIN_PAGE_SIZE, take: ADMIN_PAGE_SIZE });
const withPages = <T>(rows: T[], total: number) => ({ rows, total, pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) });
const isOneOf = <T extends string>(values: Record<string, T>, value: string | undefined): value is T => value !== undefined && Object.values(values).includes(value as T);

export async function listBooks({ q, filter, page }: ListParams) {
  const where: Prisma.BookWhereInput = {
    ...(q ? { AND: foldTurkish(q).split(" ").filter(Boolean).map((token) => ({ searchText: { contains: token } })) } : {}),
    ...(filter === "satista" ? { isActive: true } : filter === "kapali" ? { isActive: false } : filter === "tukenen" ? { inventory: { quantity: 0 } } : {}),
  };
  const [rows, total] = await Promise.all([db.book.findMany({ where, include: { ...bookCardInclude, publisher: { select: { name: true } } }, orderBy: { updatedAt: "desc" }, ...paging(page) }), db.book.count({ where })]);
  return withPages(rows, total);
}

export const getBookForEdit = (bookId: string) =>
  db.book.findUnique({
    where: { id: bookId },
    include: {
      authors: { orderBy: { position: "asc" } },
      categories: { orderBy: { isPrimary: "desc" } },
      inventory: true,
      movements: { orderBy: { createdAt: "desc" }, take: 12, include: { actor: { select: { firstName: true, lastName: true } }, order: { select: { number: true } } } },
    },
  });

export async function getBookFormOptions() {
  const [authors, publishers, categories] = await Promise.all([
    db.author.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.publisher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parent: { select: { name: true } } } }),
  ]);
  return { authors, publishers, categories: categories.map(({ id, name, parent }) => ({ id, name: parent ? `${parent.name} › ${name}` : name })).sort((a, b) => a.name.localeCompare(b.name, "tr")) };
}

export async function listInventory({ q, filter, page }: ListParams) {
  const tokens = q ? foldTurkish(q).split(" ").filter(Boolean) : [];
  const where: Prisma.InventoryWhereInput = {
    book: { isActive: true, AND: tokens.map((token) => ({ searchText: { contains: token } })) },
    ...(filter === "azalan" ? { quantity: { lte: db.inventory.fields.lowStockThreshold } } : {}),
  };
  const [rows, total] = await Promise.all([
    db.inventory.findMany({ where, include: { book: { select: { id: true, title: true, isbn: true, authors: { include: { author: { select: { name: true } } } } } } }, orderBy: [{ quantity: "asc" }, { bookId: "asc" }], ...paging(page) }),
    db.inventory.count({ where }),
  ]);
  return withPages(rows, total);
}

export async function listOrders({ q, filter, page }: ListParams) {
  const where: Prisma.OrderWhereInput = {
    ...(filter === "UYARI" ? { attentionNote: { not: null } } : filter === "IADE" ? { payments: { some: { refunds: { some: { status: "PENDING" as const } } } } } : isOneOf(OrderStatus, filter) ? { status: filter } : {}),
    ...(q ? { OR: [{ number: { contains: q.toUpperCase() } }, { contactEmail: { contains: q.toLowerCase() } }, { shipFullName: { contains: q, mode: "insensitive" as const } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, include: { _count: { select: { items: true } } }, ...paging(page) }),
    db.order.count({ where }),
  ]);
  return withPages(rows, total);
}

export async function listUsers({ q, filter, page }: ListParams) {
  const where: Prisma.UserWhereInput = {
    ...(filter === "KAPALI" ? { isActive: false } : isOneOf(Role, filter) ? { role: filter } : {}),
    ...(q ? { OR: [{ email: { contains: q.toLowerCase() } }, { firstName: { contains: q, mode: "insensitive" as const } }, { lastName: { contains: q, mode: "insensitive" as const } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, select: { id: true, email: true, firstName: true, lastName: true, role: true, isActive: true, emailVerifiedAt: true, createdAt: true, _count: { select: { orders: true } } }, ...paging(page) }),
    db.user.count({ where }),
  ]);
  return withPages(rows, total);
}

export async function listReviews({ filter, page }: ListParams) {
  const where: Prisma.ReviewWhereInput = { status: isOneOf(ReviewStatus, filter) ? filter : "PENDING" };
  const [rows, total] = await Promise.all([
    db.review.findMany({ where, orderBy: { createdAt: "asc" }, include: { book: { select: { title: true, slug: true } }, user: { select: { firstName: true, lastName: true, email: true } } }, ...paging(page) }),
    db.review.count({ where }),
  ]);
  return withPages(rows, total);
}

export const listDiscounts = () => db.discount.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }], take: 200 });

export async function listAudit({ page }: ListParams) {
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, include: { actor: { select: { firstName: true, lastName: true } } }, ...paging(page) }),
    db.auditLog.count(),
  ]);
  return withPages(rows, total);
}

export type TaxonomyRow = { id: string; name: string; description: string | null; bookCount: number; parentId?: string | null; sortOrder?: number };

export async function listTaxonomy(kind: "author" | "publisher" | "category", { q, page }: ListParams) {
  const where = q ? { name: { contains: q, mode: "insensitive" as const } } : {};
  if (kind === "author") {
    const [rows, total] = await Promise.all([db.author.findMany({ where, orderBy: { name: "asc" }, include: { _count: { select: { books: true } } }, ...paging(page) }), db.author.count({ where })]);
    return withPages(rows.map((row): TaxonomyRow => ({ id: row.id, name: row.name, description: row.bio, bookCount: row._count.books })), total);
  }
  if (kind === "publisher") {
    const [rows, total] = await Promise.all([db.publisher.findMany({ where, orderBy: { name: "asc" }, include: { _count: { select: { books: true } } }, ...paging(page) }), db.publisher.count({ where })]);
    return withPages(rows.map((row): TaxonomyRow => ({ id: row.id, name: row.name, description: row.description, bookCount: row._count.books })), total);
  }
  // Kategoriler ağaç sırasıyla ve tek sayfada gösterilir.
  const rows = await db.category.findMany({ where, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { books: true } } } });
  const toRow = (row: (typeof rows)[number]): TaxonomyRow => ({ id: row.id, name: row.name, description: row.description, bookCount: row._count.books, parentId: row.parentId, sortOrder: row.sortOrder });
  const roots = rows.filter((row) => !row.parentId || !rows.some((other) => other.id === row.parentId));
  const tree = roots.flatMap((root) => [toRow(root), ...rows.filter((row) => row.parentId === root.id).map(toRow)]);
  return { rows: tree, total: tree.length, pageCount: 1 };
}
