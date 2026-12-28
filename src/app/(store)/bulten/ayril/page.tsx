import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { TokenForm } from "@/components/auth/token-form";
import { unsubscribeAction } from "@/modules/newsletter/actions";

export const metadata: Metadata = { title: "Bültenden ayrılın", robots: { index: false }, referrer: "no-referrer" };

export default async function UnsubscribePage({ searchParams }: PageProps<"/bulten/ayril">) {
  const { jeton } = await searchParams;
  return (
    <AuthShell title="Bültenden ayrılın" intro="Artık e-posta almak istemiyorsanız düğmeye basın.">
      <TokenForm token={typeof jeton === "string" ? jeton : ""} action={unsubscribeAction} label="Bültenden ayrıl" />
    </AuthShell>
  );
}
