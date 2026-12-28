import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { TokenForm } from "@/components/auth/token-form";
import { verifyEmailAction } from "@/modules/auth/actions";

export const metadata: Metadata = { title: "E-posta doğrulama", robots: { index: false }, referrer: "no-referrer" };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/eposta-dogrula">) {
  const { jeton } = await searchParams;
  return (
    <AuthShell title="E-postanızı doğrulayın" intro="Adresin size ait olduğunu onaylamak için düğmeye basın.">
      <TokenForm token={typeof jeton === "string" ? jeton : ""} action={verifyEmailAction} label="E-postamı doğrula" />
    </AuthShell>
  );
}
