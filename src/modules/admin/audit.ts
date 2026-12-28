import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export type AuditEntry = { actorId: string; action: string; entity: string; entityId?: string; details?: Prisma.InputJsonValue };

/** Yönetim işlemlerinin izi: kim, ne zaman, neyi değiştirdi. */
export const recordAudit = (entry: AuditEntry) => db.auditLog.create({ data: entry });
