import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="container-page py-16">
      <Logo />
      <h1 className="mt-12 text-4xl">Sayfa bulunamadı</h1>
      <p className="mt-3 text-lg text-muted">Aradığınız adres yanlış veya taşınmış olabilir.</p>
      <ButtonLink href="/" className="mt-7">Ana sayfaya dön</ButtonLink>
    </main>
  );
}
