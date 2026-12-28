import "server-only";
import { runAction } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { assertPermission } from "@/modules/auth/guards";
import type { Permission } from "@/modules/auth/permissions";
import type { CurrentUser } from "@/modules/auth/session";
import { recordAudit, type AuditEntry } from "./audit";

type Outcome<T> = ActionState<T> & { audit?: Omit<AuditEntry, "actorId"> };

/**
 * Bütün yönetim eylemlerinin geçtiği kapı: yetki her istekte sunucuda denetlenir, başarılı
 * işlem denetim kaydına yazılır. Sayfada düğmenin gizli olması yetki denetimi sayılmaz.
 */
export function runAdminAction<T = undefined>(name: string, permission: Permission, handler: (admin: CurrentUser) => Promise<Outcome<T>>): Promise<ActionState<T>> {
  return runAction(`admin:${name}`, async () => {
    const admin = await assertPermission(permission);
    const { audit, ...result } = await handler(admin);
    if (result.ok && audit) await recordAudit({ ...audit, actorId: admin.id });
    return result as ActionState<T>;
  });
}
