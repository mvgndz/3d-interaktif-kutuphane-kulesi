"use client";

import type { ChangeEvent } from "react";
import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { CheckboxField, SelectField, TextArea, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { toPriceInput } from "@/lib/money";
import { deleteBookAction, saveBookAction } from "@/modules/admin/catalog-actions";
import { MAX_COVER_BYTES, MAX_COVER_LABEL } from "@/modules/media/limits";
import { PickList } from "./pick-list";

type Option = { id: string; name: string };
export type BookFormValues = {
  id: string; title: string; subtitle: string | null; isbn: string | null; description: string; language: string; translator: string | null;
  pageCount: number | null; publishedYear: number | null; binding: "PAPERBACK" | "HARDCOVER"; price: number; listPrice: number | null;
  publisherId: string; authorIds: string[]; categoryIds: string[]; isActive: boolean; isFeatured: boolean; coverImage: string | null;
};
type Props = { book?: BookFormValues; options: { authors: Option[]; publishers: Option[]; categories: Option[] } };

/** Büyük dosya sunucuya hiç gitmez; bazı barındırıcılar isteği açıklama yapmadan keser. */
const rejectLargeCover = ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
  const isLarge = (currentTarget.files?.[0]?.size ?? 0) > MAX_COVER_BYTES;
  currentTarget.setCustomValidity(isLarge ? `Kapak en fazla ${MAX_COVER_LABEL} olabilir.` : "");
  if (isLarge) currentTarget.reportValidity();
};

const group = "rounded-card border border-line bg-surface p-5 sm:p-6";

export function BookForm({ book, options }: Props) {
  return (
    <ActionForm action={saveBookAction} className="space-y-6">
      {(state) => {
        const errors = state.fieldErrors ?? {};
        return (
          <>
            <FormMessage state={state} />
            {book && <input type="hidden" name="bookId" value={book.id} />}
            <fieldset className={group}>
              <legend className="float-left mb-4 font-serif text-lg font-semibold">Kitap</legend>
              <div className="clear-both grid gap-5 sm:grid-cols-2">
                <TextField label="Kitap adı" name="title" defaultValue={book?.title} error={errors.title} maxLength={200} />
                <TextField label="Alt başlık" name="subtitle" defaultValue={book?.subtitle ?? ""} error={errors.subtitle} maxLength={200} required={false} />
                <PickList name="authorIds" label="Yazarlar" options={options.authors} initial={book?.authorIds ?? []} hint="Listede yoksa önce Yazarlar sayfasından ekleyin." error={errors.authorIds} />
                <PickList name="categoryIds" label="Kategoriler" options={options.categories} initial={book?.categoryIds ?? []} hint="İlk seçilen, kitabın ana kategorisi olur." error={errors.categoryIds} />
                <SelectField label="Yayınevi" name="publisherId" defaultValue={book?.publisherId ?? ""} error={errors.publisherId}>
                  <option value="" disabled>Yayınevi seçin</option>
                  {options.publishers.map((publisher) => <option key={publisher.id} value={publisher.id}>{publisher.name}</option>)}
                </SelectField>
                <TextField label="ISBN-13" name="isbn" defaultValue={book?.isbn ?? ""} error={errors.isbn} inputMode="numeric" required={false} hint="Kontrol hanesi denetlenir; tireli yazılabilir." />
                <TextArea className="sm:col-span-2" label="Açıklama" name="description" defaultValue={book?.description} error={errors.description} rows={8} maxLength={6000} />
              </div>
            </fieldset>
            <fieldset className={group}>
              <legend className="float-left mb-4 font-serif text-lg font-semibold">Künye</legend>
              <div className="clear-both grid gap-5 sm:grid-cols-3">
                <TextField label="Dil" name="language" defaultValue={book?.language ?? "Türkçe"} error={errors.language} />
                <TextField label="Çevirmen" name="translator" defaultValue={book?.translator ?? ""} error={errors.translator} required={false} />
                <SelectField label="Cilt" name="binding" defaultValue={book?.binding ?? "PAPERBACK"} error={errors.binding}><option value="PAPERBACK">Karton kapak</option><option value="HARDCOVER">Ciltli</option></SelectField>
                <TextField label="Sayfa sayısı" name="pageCount" type="number" min={1} defaultValue={book?.pageCount ?? ""} error={errors.pageCount} required={false} />
                <TextField label="Basım yılı" name="publishedYear" type="number" min={1450} max={2100} defaultValue={book?.publishedYear ?? ""} error={errors.publishedYear} required={false} />
              </div>
            </fieldset>
            <fieldset className={group}>
              <legend className="float-left mb-4 font-serif text-lg font-semibold">Fiyat ve yayın</legend>
              <div className="clear-both grid gap-5 sm:grid-cols-3">
                <TextField label="Satış fiyatı (TL)" name="price" inputMode="decimal" placeholder="129,90" defaultValue={toPriceInput(book?.price)} error={errors.price} />
                <TextField label="Liste fiyatı (TL)" name="listPrice" inputMode="decimal" defaultValue={toPriceInput(book?.listPrice)} error={errors.listPrice} required={false} hint="Yazılırsa üstü çizili gösterilir." />
                {!book && <TextField label="Başlangıç stoğu" name="initialStock" type="number" min={0} defaultValue={0} error={errors.initialStock} />}
                <TextField className="sm:col-span-3" label="Kapak görseli" name="cover" type="file" accept="image/jpeg,image/png,image/webp" error={errors.cover} required={false} onChange={rejectLargeCover} hint={book?.coverImage ? `Yeni dosya seçerseniz şimdiki kapağın yerine geçer. JPEG, PNG veya WebP; en çok ${MAX_COVER_LABEL}.` : `Dikey JPEG, PNG veya WebP; en az 300×450 piksel, en çok ${MAX_COVER_LABEL}.`} />
                <CheckboxField label="Satışta (mağazada görünür)" name="isActive" defaultChecked={book?.isActive ?? true} />
                <CheckboxField label="Ana sayfada öne çıkar" name="isFeatured" defaultChecked={book?.isFeatured ?? false} />
              </div>
            </fieldset>
            <SubmitButton size="lg" pendingLabel="Kaydediliyor">{book ? "Değişiklikleri kaydet" : "Kitabı ekle"}</SubmitButton>
          </>
        );
      }}
    </ActionForm>
  );
}

export function DeleteBook({ bookId }: { bookId: string }) {
  return (
    <ActionForm action={deleteBookAction} confirmText="Kitap silinsin mi? Siparişi varsa silinmez, satıştan kaldırılır.">
      {(state) => <><input type="hidden" name="bookId" value={bookId} /><FormMessage state={state} className="mb-3" /><SubmitButton variant="danger" size="sm" pendingLabel="Siliniyor">Kitabı sil</SubmitButton></>}
    </ActionForm>
  );
}
