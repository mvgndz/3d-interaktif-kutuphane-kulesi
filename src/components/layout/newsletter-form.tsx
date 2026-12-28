"use client";

import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { subscribeAction } from "@/modules/newsletter/actions";

export function NewsletterForm() {
  return (
    <ActionForm action={subscribeAction}>
      {(state) => {
        if (state.ok) return <p role="status" className="rounded-md bg-white/10 px-5 py-4 leading-relaxed">{state.message}</p>;
        const error = state.fieldErrors?.email ?? state.message;
        return (
          <>
            <label htmlFor="bulten-eposta" className="mb-2 block text-sm font-semibold">E-posta adresiniz</label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input id="bulten-eposta" name="email" type="email" required autoComplete="email" aria-invalid={error ? true : undefined} aria-describedby={error ? "bulten-hata" : undefined} className="h-12 w-full rounded-md border border-white/40 bg-transparent px-4 text-paper focus:border-gold focus:outline-3 focus:outline-gold/40" />
              <SubmitButton variant="light" className="min-h-12">Abone ol</SubmitButton>
            </div>
            {error && <p id="bulten-hata" role="alert" className="mt-2 text-sm font-medium text-[#ffc9bd]">{error}</p>}
          </>
        );
      }}
    </ActionForm>
  );
}
