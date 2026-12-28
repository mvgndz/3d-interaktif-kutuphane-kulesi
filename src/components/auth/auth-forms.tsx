"use client";

import Link from "next/link";
import { ActionForm, FormMessage } from "@/components/ui/action-form";
import { CheckboxField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction } from "@/modules/auth/actions";

const PASSWORD_HINT = "En az 10 karakter. Uzun bir cümle iyi bir paroladır.";

export function LoginForm({ next }: { next?: string }) {
  return (
    <ActionForm action={loginAction} className="space-y-5">
      {(state) => (
        <>
          <FormMessage state={state} />
          {next && <input type="hidden" name="devam" value={next} />}
          <TextField label="E-posta" name="email" type="email" autoComplete="email" error={state.fieldErrors?.email} />
          <div>
            <TextField label="Parola" name="password" type="password" autoComplete="current-password" error={state.fieldErrors?.password} />
            <Link href="/sifremi-unuttum" className="link mt-1 inline-flex min-h-9 items-center text-sm">Parolamı unuttum</Link>
          </div>
          <SubmitButton size="lg" className="w-full" pendingLabel="Giriş yapılıyor">Giriş yap</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  return (
    <ActionForm action={registerAction} className="space-y-5">
      {(state) => (
        <>
          <FormMessage state={state} />
          {next && <input type="hidden" name="devam" value={next} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Ad" name="firstName" autoComplete="given-name" maxLength={60} error={state.fieldErrors?.firstName} />
            <TextField label="Soyad" name="lastName" autoComplete="family-name" maxLength={60} error={state.fieldErrors?.lastName} />
          </div>
          <TextField label="E-posta" name="email" type="email" autoComplete="email" error={state.fieldErrors?.email} />
          <TextField label="Parola" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} hint={PASSWORD_HINT} error={state.fieldErrors?.password} />
          <CheckboxField name="acceptTerms" required error={state.fieldErrors?.acceptTerms} label={<><Link href="/bilgi/kvkk" target="_blank" className="link">KVKK aydınlatma metnini</Link> okudum.</>} />
          <SubmitButton size="lg" className="w-full" pendingLabel="Hesap açılıyor">Hesap aç</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function ForgotPasswordForm() {
  return (
    <ActionForm action={forgotPasswordAction} className="space-y-5">
      {(state) => state.ok ? <FormMessage state={state} /> : (
        <>
          <FormMessage state={state} />
          <TextField label="E-posta" name="email" type="email" autoComplete="email" error={state.fieldErrors?.email} />
          <SubmitButton size="lg" className="w-full" pendingLabel="Gönderiliyor">Sıfırlama bağlantısı gönder</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  return (
    <ActionForm action={resetPasswordAction} className="space-y-5">
      {(state) => (
        <>
          <FormMessage state={state} />
          <input type="hidden" name="token" value={token} />
          <TextField label="Yeni parola" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} hint={PASSWORD_HINT} error={state.fieldErrors?.password} />
          <SubmitButton size="lg" className="w-full" pendingLabel="Kaydediliyor">Parolayı değiştir</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
