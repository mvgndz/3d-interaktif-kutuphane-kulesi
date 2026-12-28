import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";
import { Alert } from "@/components/ui/feedback";
import { safeRedirectPath } from "@/lib/url";
import { getCurrentUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Giriş yap", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/giris">) {
  const { devam, durum } = await searchParams;
  const next = typeof devam === "string" ? safeRedirectPath(devam) : undefined;
  if (await getCurrentUser()) redirect(next ?? "/hesabim");
  const query = next ? `?devam=${encodeURIComponent(next)}` : "";
  return (
    <AuthShell title="Giriş yapın" footer={<>Hesabınız yok mu? <Link href={`/kayit${query}`} className="link font-semibold">Hesap açın</Link></>}>
      {durum === "parola-degisti" && <Alert tone="success" className="mb-6">Parolanız değişti. Yeni parolanızla girebilirsiniz.</Alert>}
      {next?.startsWith("/odeme") && <Alert className="mb-6">Siparişi tamamlamak için giriş yapın. Sepetiniz korunur.</Alert>}
      <LoginForm next={next} />
    </AuthShell>
  );
}
