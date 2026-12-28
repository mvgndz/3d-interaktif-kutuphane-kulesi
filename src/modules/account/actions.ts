"use server";

import { revalidatePath } from "next/cache";
import { formToObject, parseInput, runAction } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";
import { id, phone } from "@/lib/validation";
import { assertUser } from "@/modules/auth/guards";
import { profileSchema } from "@/modules/auth/schemas";
import { addressSchema } from "./schemas";
import { deleteAddress, saveAddress } from "./service";

export async function saveAddressAction(_: ActionState<string>, formData: FormData): Promise<ActionState<string>> {
  return runAction("save-address", async () => {
    const user = await assertUser();
    const addressId = formData.get("addressId");
    const input = parseInput(addressSchema, formToObject(formData));
    const address = await saveAddress(user.id, input, addressId ? parseInput(id, addressId) : undefined);
    revalidatePath("/hesabim/adresler");
    revalidatePath("/odeme");
    return { ok: true, message: "Adres kaydedildi.", data: address.id };
  });
}

export async function deleteAddressAction(addressId: string): Promise<ActionState> {
  return runAction("delete-address", async () => {
    const user = await assertUser();
    await deleteAddress(user.id, parseInput(id, addressId));
    revalidatePath("/hesabim/adresler");
    return { ok: true, message: "Adres silindi." };
  });
}

export async function updateProfileAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAction("update-profile", async () => {
    const user = await assertUser();
    const input = parseInput(profileSchema, formToObject(formData));
    const phoneValue = input.phone?.trim() ? parseInput(profileSchema.extend({ phone }), { ...input }).phone : null;
    await db.user.update({ where: { id: user.id }, data: { firstName: input.firstName, lastName: input.lastName, phone: phoneValue } });
    revalidatePath("/hesabim", "layout");
    return { ok: true, message: "Bilgileriniz güncellendi." };
  });
}
