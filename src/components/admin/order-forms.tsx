"use client";

import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";
import { toPriceInput } from "@/lib/money";
import { cancelOrderByStaffAction, clearAttentionAction, confirmBankTransferAction, deliverOrderAction, prepareOrderAction, refundAction, resolveRefundAction, shipOrderAction } from "@/modules/admin/order-actions";
import { CARRIER_KEYS, CARRIERS } from "@/modules/shipping/carriers";

const SIMPLE = {
  prepare: { action: prepareOrderAction, label: "Hazırlamaya başla", pending: "Kaydediliyor", confirm: undefined },
  deliver: { action: deliverOrderAction, label: "Teslim edildi olarak işaretle", pending: "Kaydediliyor", confirm: "Sipariş teslim edildi mi?" },
  confirmTransfer: { action: confirmBankTransferAction, label: "Havale geldi, ödemeyi onayla", pending: "Onaylanıyor", confirm: "Tutarı ve açıklamayı banka hesabında gördünüz mü? Onay geri alınamaz." },
  clearAttention: { action: clearAttentionAction, label: "İncelendi, uyarıyı kapat", pending: "Kapatılıyor", confirm: undefined },
} satisfies Record<string, { action: (state: ActionState, data: FormData) => Promise<ActionState>; label: string; pending: string; confirm?: string }>;

export function OrderStep({ orderId, step, variant }: { orderId: string; step: keyof typeof SIMPLE; variant?: "primary" | "outline" }) {
  const { action, label, pending, confirm } = SIMPLE[step];
  return (
    <ActionForm action={action} confirmText={confirm} className="space-y-3">
      {(state) => <><input type="hidden" name="orderId" value={orderId} />{!state.ok && <FormMessage state={state} />}<SubmitButton variant={variant} pendingLabel={pending}>{label}</SubmitButton></>}
    </ActionForm>
  );
}

export function ShipForm({ orderId, shipment }: { orderId: string; shipment?: { carrier: string | null; trackingNumber: string | null } | null }) {
  const isUpdate = Boolean(shipment?.trackingNumber);
  return (
    <ActionForm action={shipOrderAction} className="space-y-4">
      {(state) => (
        <>
          <input type="hidden" name="orderId" value={orderId} />
          <FormMessage state={state} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Kargo firması" name="carrier" defaultValue={shipment?.carrier ?? ""} error={state.fieldErrors?.carrier}>
              <option value="" disabled>Firma seçin</option>
              {CARRIER_KEYS.map((key) => <option key={key} value={key}>{CARRIERS[key].label}</option>)}
            </SelectField>
            <TextField label="Takip numarası" name="trackingNumber" defaultValue={shipment?.trackingNumber ?? ""} error={state.fieldErrors?.trackingNumber} />
          </div>
          <SubmitButton variant={isUpdate ? "outline" : "primary"} pendingLabel="Kaydediliyor">{isUpdate ? "Takip bilgisini düzelt" : "Kargoya verildi olarak kaydet"}</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function CancelByStaff({ orderId }: { orderId: string }) {
  return (
    <ActionForm action={cancelOrderByStaffAction} confirmText="Sipariş iptal edilsin mi? Ayrılan stok geri açılır." className="space-y-4">
      {(state) => <><input type="hidden" name="orderId" value={orderId} /><FormMessage state={state} /><TextField label="İptal nedeni" name="reason" error={state.fieldErrors?.reason} hint="Müşteriye gönderilen iletide yer alır." /><SubmitButton variant="danger" pendingLabel="İptal ediliyor">Siparişi iptal et</SubmitButton></>}
    </ActionForm>
  );
}

export function RefundForm({ orderId, paymentId, refundable, isManual }: { orderId: string; paymentId: string; refundable: number; isManual: boolean }) {
  return (
    <ActionForm action={refundAction} confirmText={isManual ? "Havale iadesini banka hesabınızdan ayrıca gönderdiniz mi? Bu form yalnızca kaydı tutar." : "Tutar müşterinin kartına iade edilecek. Devam edilsin mi?"} className="space-y-4">
      {(state) => (
        <>
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="paymentId" value={paymentId} />
          <FormMessage state={state} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="İade tutarı (TL)" name="amount" inputMode="decimal" defaultValue={toPriceInput(refundable)} error={state.fieldErrors?.amount} />
            <TextField label="İade nedeni" name="reason" error={state.fieldErrors?.reason} />
          </div>
          <CheckboxField label="Tutarın tamamı iade edilirse kitapları stoğa geri al" name="restock" />
          <SubmitButton variant="danger" pendingLabel="İade ediliyor">{isManual ? "Havale iadesini kaydet" : "Karta iade et"}</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function ResolveRefund({ refundId }: { refundId: string }) {
  return (
    <ActionForm action={resolveRefundAction} confirmText="iyzico panelindeki sonucu kontrol ettiniz mi?" className="mt-3 space-y-3">
      {(state) => (
        <>
          <input type="hidden" name="refundId" value={refundId} />
          <FormMessage state={state} />
          <CheckboxField label="Kitapları stoğa geri al (tam iadede)" name="restock" />
          <div className="flex flex-wrap gap-3">
            <SubmitButton size="sm" name="outcome" value="succeeded" pendingLabel="Kaydediliyor">iyzico’da iade yapılmış</SubmitButton>
            <SubmitButton size="sm" variant="outline" name="outcome" value="failed" pendingLabel="Kaydediliyor">İade yapılmamış</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
