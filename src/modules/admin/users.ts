import "server-only";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

export async function updateUserAccess(input: { userId: string; role: Role; isActive: boolean }, actorId: string) {
  if (input.userId === actorId) throw new AppError("FORBIDDEN", "Kendi yetkinizi değiştiremezsiniz. Başka bir yönetici yapmalı.");
  return db.$transaction(async (tx) => {
    // Aynı anda iki yöneticinin birbirini düşürmesi mağazayı yöneticisiz bırakmasın.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "role" = 'ADMIN' ORDER BY "id" FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: input.userId } });
    if (!user) throw new AppError("NOT_FOUND", "Kullanıcı bulunamadı.");
    const losesAdmin = user.role === "ADMIN" && user.isActive && (input.role !== "ADMIN" || !input.isActive);
    if (losesAdmin && (await tx.user.count({ where: { role: "ADMIN", isActive: true } })) <= 1) throw new AppError("CONFLICT", "Mağazada en az bir etkin yönetici kalmalı.");
    const updated = await tx.user.update({ where: { id: user.id }, data: { role: input.role, isActive: input.isActive } });
    if (!input.isActive || input.role !== user.role) await tx.session.deleteMany({ where: { userId: user.id } });
    return updated;
  });
}
