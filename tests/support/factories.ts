import { randomUUID } from "node:crypto";
import type { DiscountType, PaymentMethod, Role } from "@/generated/prisma/enums";
import { hashPassword, randomToken, sha256 } from "@/lib/crypto";
import { fromNow, HOUR } from "@/lib/dates";
import { db } from "@/lib/db";
import { ensureUserCart } from "@/modules/cart/service";
import { saveAuthor, saveBook, saveCategory, savePublisher } from "@/modules/catalog/service";
import { createOrder } from "@/modules/orders/service";
import { cookieStore } from "./request";

export const PASSWORD = "Dogru-Parola-42";
let passwordHash: Promise<string> | undefined;
let sequence = 0;
const next = () => (sequence += 1);

export async function createUser(role: Role = "CUSTOMER", data: { email?: string; isActive?: boolean } = {}) {
  passwordHash ??= hashPassword(PASSWORD);
  return db.user.create({ data: { email: `uye${next()}@ornek.test`, passwordHash: await passwordHash, firstName: "Test", lastName: "Üye", role, ...data } });
}

/** Oturumu gerçek çerez ve veritabanı kaydıyla açar; guard'lar olduğu gibi çalışır. */
export async function signIn(user: { id: string }) {
  const token = randomToken();
  await db.session.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: fromNow(HOUR) } });
  cookieStore.set("ms_oturum", token);
}

type BookOptions = { title?: string; price?: number; listPrice?: number; stock?: number; author?: string; categoryId?: string; description?: string; isActive?: boolean; pageCount?: number };
export async function createBook(options: BookOptions = {}) {
  const n = next();
  const [author, publisher, categoryId] = await Promise.all([
    saveAuthor({ name: options.author ?? `Yazar ${n}`, bio: null }),
    savePublisher({ name: `Yayınevi ${n}`, description: null }),
    options.categoryId ?? saveCategory({ name: `Kategori ${n}`, description: null, parentId: null, sortOrder: 0 }).then((category) => category.id),
  ]);
  const book = await saveBook(
    {
      title: options.title ?? `Kitap ${n}`, subtitle: null, isbn: null, description: options.description ?? "Deneme amaçlı kısa bir tanıtım yazısı.", language: "Türkçe", translator: null,
      pageCount: options.pageCount ?? 200, publishedYear: 2024, binding: "PAPERBACK", price: options.price ?? 10_000, listPrice: options.listPrice ?? null,
      publisherId: publisher!.id, authorIds: [author.id], categoryIds: [categoryId], isActive: options.isActive ?? true, isFeatured: false,
    },
    { initialStock: options.stock ?? 10 },
  );
  return book!;
}

export const createAddress = (userId: string) =>
  db.address.create({ data: { userId, title: "Ev", fullName: "Test Üye", phone: "+905321112233", city: "İzmir", district: "Bornova", line: "Kitap Sokak No 5 Daire 3", postalCode: "35000", isDefault: true } });

export const createDiscount = (data: { code: string; type: DiscountType; value?: number; minSubtotal?: number; maxUses?: number; perUserLimit?: number; endsAt?: Date; isActive?: boolean }) => db.discount.create({ data });

/** Sepeti hazır üye. */
export async function shopper(lines: { book: { id: string }; quantity?: number }[]) {
  const user = await createUser();
  const [address, cart] = await Promise.all([createAddress(user.id), ensureUserCart(user.id)]);
  await db.cartItem.createMany({ data: lines.map(({ book, quantity = 1 }) => ({ cartId: cart.id, bookId: book.id, quantity })) });
  return { user, address, cartId: cart.id };
}

export const order = (customer: { user: { id: string; email: string }; address: { id: string } }, paymentMethod: PaymentMethod = "CARD", idempotencyKey: string = randomUUID()) =>
  createOrder(customer.user, { addressId: customer.address.id, paymentMethod, note: null, idempotencyKey });

export const stockOf = async (book: { id: string }) => (await db.inventory.findUniqueOrThrow({ where: { bookId: book.id } })).quantity;

export function form(fields: Record<string, string | string[] | File>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const item of Array.isArray(value) ? value : [value]) data.append(key, item);
  return data;
}

/** Eylemin `redirect()` ile gittiği adres; yönlendirme yoksa test düşer. */
export async function redirectOf(action: Promise<unknown>): Promise<string> {
  try {
    const result = await action;
    throw new Error(`Yönlendirme bekleniyordu, sonuç: ${JSON.stringify(result)}`);
  } catch (error) {
    const digest = (error as { digest?: string }).digest ?? "";
    if (!digest.startsWith("NEXT_REDIRECT")) throw error;
    return digest.split(";").slice(2, -2).join(";");
  }
}
