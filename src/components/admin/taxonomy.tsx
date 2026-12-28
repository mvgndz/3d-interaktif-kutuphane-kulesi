"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/cn";
import { deleteTaxonomyAction, saveAuthorAction, saveCategoryAction, savePublisherAction } from "@/modules/admin/catalog-actions";
import type { TaxonomyRow } from "@/modules/admin/queries";

type Kind = "author" | "publisher" | "category";
const TEXTS = {
  author: { save: saveAuthorAction, name: "Yazar adı", description: "Biyografi", field: "bio", add: "Yazar ekle" },
  publisher: { save: savePublisherAction, name: "Yayınevi adı", description: "Tanıtım", field: "description", add: "Yayınevi ekle" },
  category: { save: saveCategoryAction, name: "Kategori adı", description: "Açıklama", field: "description", add: "Kategori ekle" },
} as const;

function RecordForm({ kind, record, parents, onClose }: { kind: Kind; record?: TaxonomyRow; parents: TaxonomyRow[]; onClose: () => void }) {
  const texts = TEXTS[kind];
  return (
    <ActionForm action={texts.save} onSuccess={record ? undefined : onClose} className="space-y-4 rounded-card border border-line-strong/50 bg-paper p-5">
      {(state) => (
        <>
          <FormMessage state={state} />
          {record && <input type="hidden" name="recordId" value={record.id} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={texts.name} name="name" defaultValue={record?.name} error={state.fieldErrors?.name} autoFocus />
            {kind === "category" && (
              <>
                <SelectField label="Üst kategori" name="parentId" defaultValue={record?.parentId ?? ""} error={state.fieldErrors?.parentId} required={false}>
                  <option value="">Yok, ana kategori</option>
                  {parents.filter((parent) => parent.id !== record?.id).map((parent) => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
                </SelectField>
                <TextField label="Sıra" name="sortOrder" type="number" min={0} defaultValue={record?.sortOrder ?? 0} error={state.fieldErrors?.sortOrder} hint="Küçük sayı menüde önce gelir." />
              </>
            )}
          </div>
          <TextArea label={texts.description} name={texts.field} defaultValue={record?.description ?? ""} error={state.fieldErrors?.[texts.field]} rows={3} required={false} />
          <div className="flex gap-3"><SubmitButton pendingLabel="Kaydediliyor">Kaydet</SubmitButton><Button variant="quiet" onClick={onClose}>Kapat</Button></div>
        </>
      )}
    </ActionForm>
  );
}

export function TaxonomyManager({ kind, rows }: { kind: Kind; rows: TaxonomyRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const parents = rows.filter((row) => !row.parentId);
  const close = () => setOpenId(null);
  return (
    <>
      <div className="mb-5">{openId === "yeni" ? <RecordForm kind={kind} parents={parents} onClose={close} /> : <Button onClick={() => setOpenId("yeni")}><Plus aria-hidden className="size-5" />{TEXTS[kind].add}</Button>}</div>
      {rows.length === 0 && <p className="text-muted">Kayıt bulunamadı.</p>}
      <ul className="divide-y divide-line rounded-card border border-line bg-surface empty:hidden">
        {rows.map((row) => (
          <li key={row.id} className="px-4 py-3">
            <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", row.parentId && "pl-6")}>
              <span className="min-w-0 grow"><b className="font-semibold">{row.name}</b><span className="ml-3 text-sm text-muted">{row.bookCount} kitap</span></span>
              <Button size="sm" variant="quiet" aria-expanded={openId === row.id} onClick={() => setOpenId(openId === row.id ? null : row.id)}><Pencil aria-hidden className="size-4" />Düzenle<span className="sr-only">: {row.name}</span></Button>
              <ActionForm action={deleteTaxonomyAction} confirmText={`"${row.name}" silinsin mi?`} className="flex flex-wrap items-center gap-3">
                {(state) => <><input type="hidden" name="kind" value={kind} /><input type="hidden" name="recordId" value={row.id} /><SubmitButton size="sm" variant="quiet" pendingLabel="Siliniyor">Sil<span className="sr-only">: {row.name}</span></SubmitButton>{!state.ok && <FormMessage state={state} className="max-w-sm" />}</>}
              </ActionForm>
            </div>
            {openId === row.id && <div className="mt-3"><RecordForm kind={kind} record={row} parents={parents} onClose={close} /></div>}
          </li>
        ))}
      </ul>
    </>
  );
}
