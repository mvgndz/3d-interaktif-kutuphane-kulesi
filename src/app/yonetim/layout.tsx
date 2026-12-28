import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/admin-nav";
import { requirePermission } from "@/modules/auth/guards";
import { permissionsOf, ROLE_LABELS } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: { default: "Yönetim", template: "%s | Yönetim" }, robots: { index: false, follow: false } };

/** Düzen her gezinmede yeniden çizilmez; bu yüzden her sayfa kendi yetkisini ayrıca denetler. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePermission("dashboard:view");
  return (
      <div className="grid grow bg-[#f7f1e5] lg:grid-cols-[15rem_minmax(0,1fr)]">
        <AdminNav permissions={[...permissionsOf(user.role)]} />
        <div className="min-w-0">
          <p className="px-5 pt-4 text-right text-sm text-muted sm:px-8">{user.firstName} {user.lastName}, {ROLE_LABELS[user.role]}</p>
          <main className="px-5 pt-2 pb-16 sm:px-8">{children}</main>
        </div>
      </div>
  );
}
