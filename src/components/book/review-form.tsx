"use client";

import { Star } from "lucide-react";
import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { TextArea } from "@/components/ui/field";
import { Alert } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { submitReviewAction } from "@/modules/reviews/actions";

const RATINGS = [5, 4, 3, 2, 1];

export function ReviewForm({ bookId, existing }: { bookId: string; existing: { rating: number; body: string; isPending: boolean } | null }) {
  return (
    <ActionForm action={submitReviewAction} className="space-y-4">
      {(state) => (state.ok ? <FormMessage state={state} /> : <>
      {existing?.isPending && <Alert>Yorumunuz onay bekliyor. Dilerseniz değiştirebilirsiniz.</Alert>}
      <input type="hidden" name="bookId" value={bookId} />
      <fieldset>
        <legend className="text-sm font-semibold">Puanınız</legend>
        {/* Ters sıra: seçilen yıldızdan önceki yıldızlar CSS ile boyanabilir. */}
        <div className="flex w-fit flex-row-reverse">
          {RATINGS.map((rating) => (
            <label key={rating} className="peer cursor-pointer p-1 text-line-strong/60 peer-hover:text-gold hover:text-gold has-checked:text-gold peer-has-checked:text-gold has-focus-visible:outline-3 has-focus-visible:outline-brand">
              <input type="radio" name="rating" value={rating} required defaultChecked={existing?.rating === rating} className="sr-only" />
              <span className="sr-only">{rating} yıldız</span>
              <Star aria-hidden className="size-7 fill-current" />
            </label>
          ))}
        </div>
        {state.fieldErrors?.rating && <p className="text-sm font-medium text-wine">{state.fieldErrors.rating}</p>}
      </fieldset>
      <TextArea label="Yorumunuz" name="body" minLength={10} maxLength={2000} defaultValue={existing?.body} error={state.fieldErrors?.body} hint="Kitabı okuyacaklara ne söylemek istersiniz?" />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Gönderiliyor">{existing ? "Yorumu güncelle" : "Yorumu gönder"}</SubmitButton>
      </>)}
    </ActionForm>
  );
}
