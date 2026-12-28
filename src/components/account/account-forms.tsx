"use client";

import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { Alert } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateProfileAction } from "@/modules/account/actions";
import { changePasswordAction, resendVerificationAction } from "@/modules/auth/actions";

export function ProfileForm({ user }: { user: { firstName: string; lastName: string; phone: string | null; email: string } }) {
  return (
    <ActionForm action={updateProfileAction} className="space-y-5">
      {(state) => (
        <>
          <FormMessage state={state} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Ad" name="firstName" autoComplete="given-name" maxLength={60} defaultValue={user.firstName} error={state.fieldErrors?.firstName} />
            <TextField label="Soyad" name="lastName" autoComplete="family-name" maxLength={60} defaultValue={user.lastName} error={state.fieldErrors?.lastName} />
          </div>
          <TextField label="Telefon" name="phone" type="tel" autoComplete="tel" placeholder="05xx xxx xx xx" required={false} defaultValue={user.phone ?? ""} error={state.fieldErrors?.phone} />
          <TextField label="E-posta" type="email" value={user.email} disabled readOnly hint="E-posta adresini değiştirmek için bizimle iletişime geçin." />
          <SubmitButton pendingLabel="Kaydediliyor">Bilgileri kaydet</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changePasswordAction} resetOnSuccess className="space-y-5">
      {(state) => (
        <>
          <FormMessage state={state} />
          <TextField label="Mevcut parola" name="currentPassword" type="password" autoComplete="current-password" error={state.fieldErrors?.currentPassword} />
          <TextField label="Yeni parola" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} hint="En az 10 karakter." error={state.fieldErrors?.password} />
          <SubmitButton pendingLabel="Değiştiriliyor">Parolayı değiştir</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function VerifyEmailNotice({ email }: { email: string }) {
  return (
    <ActionForm action={resendVerificationAction} className="mb-8">
      {(state) => state.message ? <FormMessage state={state} /> : (
        <Alert tone="warning" title="E-posta adresiniz doğrulanmadı">
          <p>{email} adresine gönderdiğimiz bağlantıyı açın.</p>
          <button type="submit" className="mt-1 min-h-9 font-semibold underline underline-offset-4">Bağlantıyı yeniden gönder</button>
        </Alert>
      )}
    </ActionForm>
  );
}
