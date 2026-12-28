import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { TokenForm } from "@/components/auth/token-form";
import { confirmSubscriptionAction } from "@/modules/newsletter/actions";

export const metadata: Metadata = { title: "Bülten aboneliği", robots: { index: false }, referrer: "no-referrer" };

export default async function ConfirmNewsletterPage({ searchParams }: PageProps<"/bulten/onayla">) {
  const { jeton } = await searchParams;
  return (
    <AuthShell title="Bülten aboneliği" intro="Aboneliği başlatmak için onaylayın.">
      <TokenForm token={typeof jeton === "string" ? jeton : ""} action={confirmSubscriptionAction} label="Aboneliği onayla" />
    </AuthShell>
  );
}
