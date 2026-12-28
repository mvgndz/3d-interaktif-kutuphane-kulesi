"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { DiscountType, Role } from "@/generated/prisma/enums";
import { deleteDiscountAction, moderateReviewAction, saveDiscountAction, updateUserAction } from "@/modules/admin/store-actions";
import { ROLE_LABELS } from "@/modules/auth/permissions";

/** Alanlar formda yazıldığı biçimde gelir; dönüşümü sunucu yapar. */
export type DiscountValues = { id: string; code: string; description: string; type: DiscountType; value: string; minSubtotal: string; maxUses: string; perUserLimit: string; startsOn: string; endsOn: string; isActive: boolean };

function DiscountForm({ discount, onClose }: { discount?: DiscountValues; onClose: () => void }) {
  const [type, setType] = useState<DiscountType>(discount?.type ?? "PERCENT");
  return (
    <ActionForm action={saveDiscountAction} onSuccess={discount ? undefined : onClose} className="space-y-5 rounded-card border border-line-strong/50 bg-paper p-5">
      {(state) => {
        const errors = state.fieldErrors ?? {};
        return (
          <>
            <FormMessage state={state} />
            {discount && <input type="hidden" name="recordId" value={discount.id} />}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <TextField label="Kod" name="code" defaultValue={discount?.code} error={errors.code} hint="Büyük harf, rakam ve tire" autoFocus />
              <SelectField label="Tür" name="type" value={type} onChange={(event) => setType(event.target.value as DiscountType)} error={errors.type}><option value="PERCENT">Yüzde</option><option value="FIXED">Sabit tutar</option><option value="FREE_SHIPPING">Ücretsiz kargo</option></SelectField>
              {type !== "FREE_SHIPPING" && <TextField key={type} label={type === "PERCENT" ? "Yüzde" : "Tutar (TL)"} name="value" inputMode="decimal" defaultValue={type === discount?.type ? discount.value : ""} error={errors.value} />}
              <TextField label="En az sepet tutarı (TL)" name="minSubtotal" inputMode="decimal" defaultValue={discount?.minSubtotal} error={errors.minSubtotal} required={false} />
              <TextField label="Toplam kullanım sınırı" name="maxUses" type="number" min={1} defaultValue={discount?.maxUses} error={errors.maxUses} required={false} />
              <TextField label="Kişi başı sınır" name="perUserLimit" type="number" min={1} defaultValue={discount?.perUserLimit} error={errors.perUserLimit} required={false} />
              <TextField label="Başlangıç günü" name="startsOn" type="date" defaultValue={discount?.startsOn} error={errors.startsOn} required={false} />
              <TextField label="Bitiş günü (dâhil)" name="endsOn" type="date" defaultValue={discount?.endsOn} error={errors.endsOn} required={false} />
              <TextField label="Not" name="description" defaultValue={discount?.description} error={errors.description} maxLength={200} required={false} />
            </div>
            <CheckboxField label="Etkin" name="isActive" defaultChecked={discount?.isActive ?? true} />
            <div className="flex gap-3"><SubmitButton pendingLabel="Kaydediliyor">Kaydet</SubmitButton><Button variant="quiet" onClick={onClose}>Kapat</Button></div>
          </>
        );
      }}
    </ActionForm>
  );
}

export function NewDiscount() {
  const [isOpen, setOpen] = useState(false);
  return isOpen ? <DiscountForm onClose={() => setOpen(false)} /> : <Button onClick={() => setOpen(true)}><Plus aria-hidden className="size-5" />İndirim ekle</Button>;
}

export function DiscountControls({ discount }: { discount: DiscountValues }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="quiet" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}><Pencil aria-hidden className="size-4" />Düzenle<span className="sr-only">: {discount.code}</span></Button>
        <ActionForm action={deleteDiscountAction} confirmText={`${discount.code} silinsin mi?`}>
          {(state) => <><input type="hidden" name="recordId" value={discount.id} /><SubmitButton size="sm" variant="quiet" pendingLabel="Siliniyor">Sil<span className="sr-only">: {discount.code}</span></SubmitButton><FormMessage state={state} className="mt-2" /></>}
        </ActionForm>
      </div>
      {isOpen && <div className="mt-3 w-full basis-full"><DiscountForm discount={discount} onClose={() => setOpen(false)} /></div>}
    </>
  );
}

export function ReviewDecision({ reviewId, status }: { reviewId: string; status: "PENDING" | "APPROVED" | "REJECTED" }) {
  return (
    <ActionForm action={moderateReviewAction} className="flex flex-wrap items-center gap-3">
      {(state) => (
        <>
          <input type="hidden" name="reviewId" value={reviewId} />
          {status !== "APPROVED" && <SubmitButton size="sm" name="status" value="APPROVED" pendingLabel="Kaydediliyor">Yayımla</SubmitButton>}
          {status !== "REJECTED" && <SubmitButton size="sm" variant="outline" name="status" value="REJECTED" pendingLabel="Kaydediliyor">{status === "APPROVED" ? "Yayından kaldır" : "Reddet"}</SubmitButton>}
          {!state.ok && <FormMessage state={state} />}
        </>
      )}
    </ActionForm>
  );
}

export function UserAccessForm({ user }: { user: { id: string; name: string; role: Role; isActive: boolean } }) {
  return (
    <ActionForm action={updateUserAction} confirmText={`${user.name} için yetki değişsin mi? Açık oturumları kapanır.`} className="flex flex-wrap items-end gap-2">
      {(state) => (
        <>
          <input type="hidden" name="userId" value={user.id} />
          <SelectField label={`${user.name}: rol`} hideLabel name="role" defaultValue={user.role} className="w-44">{Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
          <SelectField label={`${user.name}: hesap durumu`} hideLabel name="isActive" defaultValue={String(user.isActive)} className="w-28"><option value="true">Açık</option><option value="false">Kapalı</option></SelectField>
          <SubmitButton variant="outline" pendingLabel="Kaydediliyor">Kaydet</SubmitButton>
          {!state.ok && <FormMessage state={state} className="basis-full" />}
        </>
      )}
    </ActionForm>
  );
}
