import type { Metadata } from "next";
import { VerifyEmailNotice } from "@/components/account/account-forms";
import { AccountNav } from "@/components/account/account-nav";
import { isMailConfigured } from "@/lib/env";
import { requireUser } from "@/modules/auth/guards";
import { hasPermission } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: { default: "Hesabım", template: "%s | MasterStore" }, robots: { index: false } };

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="container-page grid gap-x-16 gap-y-8 pt-10 lg:grid-cols-[13rem_1fr] lg:pt-14">
      <div><AccountNav isStaff={hasPermission(user.role, "dashboard:view")} /></div>
      <div className="min-w-0">
        {!user.emailVerified && (isMailConfigured() || process.env.NODE_ENV !== "production") && <VerifyEmailNotice email={user.email} />}
        {children}
      </div>
    </div>
  );
}
