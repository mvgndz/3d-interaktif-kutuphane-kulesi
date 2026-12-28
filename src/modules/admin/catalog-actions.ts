"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { formToObject, parseInput } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { expireCatalog } from "@/lib/cache";
import { id } from "@/lib/validation";
import { authorSchema, bookSchema, categorySchema, publisherSchema, stockSchema } from "@/modules/catalog/schemas";
import { adjustInventory, deleteBook, deleteTaxonomy, saveAuthor, saveBook, saveCategory, savePublisher } from "@/modules/catalog/service";
import { storeCover } from "@/modules/media/covers";
import { runAdminAction } from "./action";
import { recordAudit } from "./audit";

const refresh = () => {
  expireCatalog();
  revalidatePath("/yonetim", "layout");
};
const optionalId = (value: FormDataEntryValue | null) => (value ? parseInput(id, value) : undefined);

export async function saveBookAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("save-book", "catalog:manage", async (admin) => {
    const bookId = optionalId(formData.get("bookId"));
    const input = parseInput(bookSchema, formToObject(formData));
    const initialStock = bookId ? 0 : parseInput(z.object({ initialStock: z.coerce.number({ error: "Stok adedi yazın." }).int("Stok tam sayı olmalı.").min(0, "Stok eksi olamaz.").max(100_000) }), { initialStock: formData.get("initialStock") }).initialStock;
    const file = formData.get("cover");
    const cover = file instanceof File && file.size > 0 ? await storeCover(file) : null;
    const book = await saveBook(input, { bookId, cover, initialStock, actorId: admin.id });
    refresh();
    const audit = { action: bookId ? "kitap.güncelle" : "kitap.ekle", entity: "Book", entityId: book!.id, details: { title: book!.title, price: book!.price } };
    if (bookId) return { ok: true, message: "Kitap kaydedildi.", audit };
    await recordAudit({ ...audit, actorId: admin.id });
    redirect(`/yonetim/kitaplar/${book!.id}?durum=eklendi`);
  });
}

export async function deleteBookAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("delete-book", "catalog:manage", async (admin) => {
    const bookId = parseInput(id, formData.get("bookId"));
    const outcome = await deleteBook(bookId);
    refresh();
    await recordAudit({ actorId: admin.id, action: outcome === "deleted" ? "kitap.sil" : "kitap.satıştan-kaldır", entity: "Book", entityId: bookId });
    redirect(`/yonetim/kitaplar?durum=${outcome === "deleted" ? "silindi" : "arsivlendi"}`);
  });
}

export async function adjustStockAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("adjust-stock", "inventory:manage", async (admin) => {
    const bookId = parseInput(id, formData.get("bookId"));
    const input = parseInput(stockSchema, formToObject(formData));
    await adjustInventory(bookId, input, admin.id);
    refresh();
    return { ok: true, message: "Stok güncellendi.", audit: { action: "stok.düzelt", entity: "Book", entityId: bookId, details: input } };
  });
}

export async function saveAuthorAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("save-author", "catalog:manage", async () => {
    const recordId = optionalId(formData.get("recordId"));
    const record = await saveAuthor(parseInput(authorSchema, formToObject(formData)), recordId);
    refresh();
    return { ok: true, message: "Yazar kaydedildi.", audit: { action: recordId ? "yazar.güncelle" : "yazar.ekle", entity: "Author", entityId: record.id, details: { name: record.name } } };
  });
}

export async function savePublisherAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("save-publisher", "catalog:manage", async () => {
    const recordId = optionalId(formData.get("recordId"));
    const record = await savePublisher(parseInput(publisherSchema, formToObject(formData)), recordId);
    refresh();
    return { ok: true, message: "Yayınevi kaydedildi.", audit: { action: recordId ? "yayınevi.güncelle" : "yayınevi.ekle", entity: "Publisher", entityId: record.id, details: { name: record.name } } };
  });
}

export async function saveCategoryAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("save-category", "catalog:manage", async () => {
    const recordId = optionalId(formData.get("recordId"));
    const record = await saveCategory(parseInput(categorySchema, formToObject(formData)), recordId);
    refresh();
    return { ok: true, message: "Kategori kaydedildi.", audit: { action: recordId ? "kategori.güncelle" : "kategori.ekle", entity: "Category", entityId: record.id, details: { name: record.name } } };
  });
}

export async function deleteTaxonomyAction(_: ActionState, formData: FormData): Promise<ActionState> {
  return runAdminAction("delete-taxonomy", "catalog:manage", async () => {
    const kind = parseInput(z.enum(["author", "publisher", "category"]), formData.get("kind"));
    const recordId = parseInput(id, formData.get("recordId"));
    await deleteTaxonomy(kind, recordId);
    refresh();
    return { ok: true, message: "Kayıt silindi.", audit: { action: `${kind}.sil`, entity: kind, entityId: recordId } };
  });
}
