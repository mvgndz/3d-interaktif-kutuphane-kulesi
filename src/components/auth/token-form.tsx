"use client";

import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

/** E-posta bağlantılarında işlem düğmeyle yapılır; bağlantıyı önden açan tarayıcılar jetonu harcayamaz. */
export function TokenForm({ token, action, label }: { token: string; action: (state: ActionState, formData: FormData) => Promise<ActionState>; label: string }) {
  return (
    <ActionForm action={action} className="space-y-5">
      {(state) => (
        <>
          <FormMessage state={state} />
          <input type="hidden" name="jeton" value={token} />
          {!state.ok && <SubmitButton size="lg" pendingLabel="İşleniyor">{label}</SubmitButton>}
        </>
      )}
    </ActionForm>
  );
}
