import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import type { Role } from "@/generated/prisma/enums";
import { randomToken, sha256 } from "@/lib/crypto";
import { DAY, fromNow, HOUR } from "@/lib/dates";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";

const SESSION_LIFETIME = 30 * DAY;

const isSecure = () => getEnv().APP_URL.startsWith("https://");
const cookieName = () => (isSecure() ? "__Host-ms_oturum" : "ms_oturum");

export type CurrentUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  emailVerified: boolean;
  sessionId: string;
};

export async function createSession(userId: string): Promise<void> {
  const token = randomToken();
  const expiresAt = fromNow(SESSION_LIFETIME);
  const userAgent = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  await db.session.create({ data: { userId, tokenHash: sha256(token), expiresAt, userAgent } });
  (await cookies()).set(cookieName(), token, {
    httpOnly: true,
    secure: isSecure(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** İstek başına bir kez sorgulanır (React cache). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt <= new Date() || !session.user.isActive) return null;

  if (Date.now() - session.lastSeenAt.getTime() > HOUR) {
    await db.session.updateMany({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  const { user } = session;
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
    emailVerified: user.emailVerifiedAt !== null,
    sessionId: session.id,
  };
});

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(cookieName())?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  // __Host- önekli çerez silinirken de Secure ve Path=/ ister.
  store.set(cookieName(), "", { httpOnly: true, secure: isSecure(), sameSite: "lax", path: "/", maxAge: 0 });
}
