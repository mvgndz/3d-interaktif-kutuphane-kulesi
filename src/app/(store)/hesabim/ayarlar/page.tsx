import type { Metadata } from "next";
import { PasswordForm, ProfileForm } from "@/components/account/account-forms";
import { requireUser } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Hesap ayarları" };

export default async function SettingsPage() {
  const { firstName, lastName, phone, email } = await requireUser();
  return (
    <div className="max-w-xl">
      <h1 className="mb-8 text-4xl">Hesap ayarları</h1>
      <section aria-labelledby="bilgiler"><h2 id="bilgiler" className="mb-5 text-2xl">Kişisel bilgiler</h2><ProfileForm user={{ firstName, lastName, phone, email }} /></section>
      <section aria-labelledby="parola" className="mt-14 border-t border-line pt-10"><h2 id="parola" className="mb-5 text-2xl">Parola</h2><PasswordForm /></section>
    </div>
  );
}
