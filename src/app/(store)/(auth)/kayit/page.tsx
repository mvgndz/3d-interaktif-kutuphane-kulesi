import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/auth-forms";
import { AuthShell } from "@/components/auth/auth-shell";
import { safeRedirectPath } from "@/lib/url";
import { getCurrentUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Hesap aç", robots: { index: false } };

export default async function RegisterPage({ searchParams }: PageProps<"/kayit">) {
  const { devam } = await searchParams;
  const next = typeof devam === "string" ? safeRedirectPath(devam) : undefined;
  if (await getCurrentUser()) redirect(next ?? "/hesabim");
  const query = next ? `?devam=${encodeURIComponent(next)}` : "";
  return (
    <AuthShell title="Hesap açın" intro="Siparişlerinizi izleyin, adreslerinizi saklayın, okuduklarınıza yorum yazın." footer={<>Zaten hesabınız var mı? <Link href={`/giris${query}`} className="link font-semibold">Giriş yapın</Link></>}>
      <RegisterForm next={next} />
    </AuthShell>
  );
}
