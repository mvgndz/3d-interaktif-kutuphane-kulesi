import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Yeni parola", robots: { index: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/sifre-sifirla">) {
  const { jeton } = await searchParams;
  if (typeof jeton !== "string" || !jeton) {
    return (
      <AuthShell title="Bağlantı eksik">
        <Alert tone="danger">Bağlantı eksik kopyalanmış olabilir. E-postadaki bağlantıyı yeniden açın veya yeni bir bağlantı isteyin.</Alert>
        <ButtonLink href="/sifremi-unuttum" className="mt-6">Yeni bağlantı iste</ButtonLink>
      </AuthShell>
    );
  }
  return <AuthShell title="Yeni parolanızı belirleyin" intro="Diğer cihazlardaki oturumlar kapatılır."><ResetPasswordForm token={jeton} /></AuthShell>;
}
