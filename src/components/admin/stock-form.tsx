"use client";

import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { adjustStockAction } from "@/modules/admin/catalog-actions";

export function StockForm({ bookId, lowStockThreshold }: { bookId: string; lowStockThreshold: number }) {
  return (
    <ActionForm action={adjustStockAction} className="space-y-4">
      {(state) => (
        <>
          <input type="hidden" name="bookId" value={bookId} />
          <FormMessage state={state} />
          <SelectField label="İşlem" name="mode" defaultValue="add"><option value="add">Stoğa ekle veya düş</option><option value="set">Sayım sonucunu yaz</option></SelectField>
          <TextField label="Adet" name="amount" type="number" error={state.fieldErrors?.amount} hint="Düşmek için eksi yazın: -2" />
          <TextField label="Azalan stok sınırı" name="lowStockThreshold" type="number" min={0} defaultValue={lowStockThreshold} error={state.fieldErrors?.lowStockThreshold} />
          <TextField label="Not" name="note" maxLength={200} required={false} error={state.fieldErrors?.note} />
          <SubmitButton pendingLabel="Kaydediliyor">Stoğu güncelle</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
