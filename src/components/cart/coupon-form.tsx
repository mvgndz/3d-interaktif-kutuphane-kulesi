"use client";

import { ActionForm } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { applyCouponAction, removeCouponAction } from "@/modules/cart/actions";

export function CouponForm({ coupon }: { coupon: { code: string; error: string | null } | null }) {
  if (coupon) {
    return (
      <ActionForm action={removeCouponAction} className="flex items-center justify-between gap-3 rounded-md border border-dashed border-line-strong/60 py-1.5 pr-1.5 pl-4">
        <p className="min-w-0 text-sm">
          Kupon: <b className="break-all">{coupon.code}</b>
          {coupon.error && <span role="alert" className="block text-wine">{coupon.error}</span>}
        </p>
        <SubmitButton variant="quiet" size="sm">Kaldır</SubmitButton>
      </ActionForm>
    );
  }
  return (
    <ActionForm action={applyCouponAction} className="flex items-start gap-2">
      {(state) => (
        <>
          <TextField label="Kupon kodu" hideLabel placeholder="Kupon kodu" name="code" autoComplete="off" maxLength={32} className="grow" error={state.ok ? undefined : (state.fieldErrors?.code ?? state.message)} />
          <SubmitButton variant="outline">Uygula</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
