import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { hasPermission, type Permission } from "./permissions";
import { getCurrentUser, type CurrentUser } from "./session";

/** Sayfalar için: oturum yoksa girişe yönlendirir ve sonrasında aynı sayfaya döndürür. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user) return user;
  const path = (await headers()).get("x-current-path") ?? "/hesabim";
  redirect(`/giris?devam=${encodeURIComponent(path)}`);
}

/** Yönetim sayfaları için: yetkisi olmayan üyeye sayfanın varlığı belli edilmez. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!hasPermission(user.role, permission)) notFound();
  return user;
}

/** Sunucu eylemleri ve API için: yönlendirme yerine hata fırlatır. */
export async function assertUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHENTICATED", "Bu işlem için giriş yapmalısınız.");
  return user;
}

export async function assertPermission(permission: Permission): Promise<CurrentUser> {
  const user = await assertUser();
  if (!hasPermission(user.role, permission)) throw new AppError("FORBIDDEN", "Bu işlem için yetkiniz yok.");
  return user;
}
