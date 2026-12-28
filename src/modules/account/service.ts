import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AddressInput } from "./schemas";

const MAX_ADDRESSES = 10;

export const listAddresses = (userId: string) =>
  db.address.findMany({ where: { userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });

/** Sahiplik koşulu sorgunun içindedir; başkasının adresi "bulunamadı" olur. */
export async function getAddress(userId: string, addressId: string) {
  const address = await db.address.findFirst({ where: { id: addressId, userId } });
  if (!address) throw new AppError("NOT_FOUND", "Adres bulunamadı.");
  return address;
}

export async function saveAddress(userId: string, input: AddressInput, addressId?: string) {
  if (addressId) await getAddress(userId, addressId);
  return db.$transaction(async (tx) => {
    const count = await tx.address.count({ where: { userId } });
    if (!addressId && count >= MAX_ADDRESSES) throw new AppError("CONFLICT", `En fazla ${MAX_ADDRESSES} adres kaydedebilirsiniz.`);
    const isDefault = input.isDefault || count === 0;
    if (isDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    const data = { ...input, isDefault };
    return addressId ? tx.address.update({ where: { id: addressId }, data }) : tx.address.create({ data: { ...data, userId } });
  });
}

export async function deleteAddress(userId: string, addressId: string) {
  const address = await getAddress(userId, addressId);
  await db.$transaction(async (tx) => {
    await tx.address.delete({ where: { id: address.id } });
    if (!address.isDefault) return;
    const next = await tx.address.findFirst({ where: { userId }, orderBy: { createdAt: "asc" } });
    if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
  });
}
