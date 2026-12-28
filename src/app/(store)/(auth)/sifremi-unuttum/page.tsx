import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata: Metadata = { title: "Parolamı unuttum", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Parolanızı sıfırlayın" intro="Hesabınızın e-posta adresini yazın, size bir bağlantı gönderelim." footer={<Link href="/giris" className="link">Giriş sayfasına dönün</Link>}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
