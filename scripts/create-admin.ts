import "dotenv/config";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { email as emailField, password as passwordField, text } from "@/lib/validation";
import { z } from "zod";

/**
 * İlk yöneticiyi oluşturur veya var olan hesabı yönetici yapar.
 *   npm run admin:create -- yonetici@ornek.com "Ad" "Soyad"
 * Parola ekrandan gizli sorulur; otomasyonda ADMIN_PASSWORD değişkeninden okunur.
 */
async function askPassword(question: string): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  if (!process.stdin.isTTY) throw new Error("Parola sorulamıyor: ADMIN_PASSWORD değişkenini tanımlayın.");
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  process.stdout.write(question);
  return new Promise((resolve) => prompt.question("", (answer) => {
    prompt.close();
    process.stdout.write("\n");
    resolve(answer);
  }));
}

async function main() {
  const [emailArg, firstNameArg, lastNameArg] = process.argv.slice(2);
  const { email } = z.object({ email: emailField }).parse({ email: emailArg });
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    await db.$transaction([
      db.user.update({ where: { id: existing.id }, data: { role: "ADMIN", isActive: true } }),
      db.session.deleteMany({ where: { userId: existing.id } }),
    ]);
    console.log(`${email} artık yönetici. Parolası değişmedi; yeniden giriş yapmalı.`);
    return;
  }
  const names = z.object({ firstName: text("Ad", 60), lastName: text("Soyad", 60) }).parse({ firstName: firstNameArg, lastName: lastNameArg });
  const password = passwordField.parse(await askPassword("Parola (en az 10 karakter): "));
  await db.user.create({ data: { email, ...names, role: "ADMIN", passwordHash: await hashPassword(password), emailVerifiedAt: new Date() } });
  console.log(`Yönetici oluşturuldu: ${email}`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof z.ZodError ? error.issues.map((issue) => issue.message).join("\n") : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
