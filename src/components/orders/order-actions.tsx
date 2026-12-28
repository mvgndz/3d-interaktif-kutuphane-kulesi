"use client";

import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelOrderAction, retryPaymentAction } from "@/modules/orders/actions";

export function RetryPayment({ number }: { number: string }) {
  return (
    <ActionForm action={retryPaymentAction} className="space-y-3">
      {(state) => (
        <>
          <input type="hidden" name="number" value={number} />
          <FormMessage state={state} />
          <SubmitButton pendingLabel="Ödeme sayfası açılıyor">Kartla öde</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function CancelOrder({ number }: { number: string }) {
  return (
    <ActionForm action={cancelOrderAction} confirmText="Sipariş iptal edilsin mi? Ayrılan kitaplar yeniden satışa açılır." className="space-y-3">
      {(state) => (
        <>
          <input type="hidden" name="number" value={number} />
          <FormMessage state={state} />
          {!state.ok && <SubmitButton variant="danger" pendingLabel="İptal ediliyor">Siparişi iptal et</SubmitButton>}
        </>
      )}
    </ActionForm>
  );
}
