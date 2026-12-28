import { describe, expect, it } from "vitest";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { changePasswordAction, forgotPasswordAction, loginAction, logoutAction, registerAction, resetPasswordAction } from "@/modules/auth/actions";
import { assertUser } from "@/modules/auth/guards";
import { authenticate, resetPassword, verifyEmail } from "@/modules/auth/service";
import { getCurrentUser } from "@/modules/auth/session";
import { createUser, form, PASSWORD, redirectOf, signIn } from "../support/factories";
import { cookieStore } from "../support/request";

const IDLE = { ok: false } as never;
const issue = async (userId: string, type: "EMAIL_VERIFICATION" | "PASSWORD_RESET", expiresAt = new Date(Date.now() + 60_000)) => {
  const token = `jeton-${userId}-${type}-${expiresAt.getTime()}`;
  await db.authToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt } });
  return token;
};
const registration = { firstName: "Ayşe", lastName: "Yıldız", email: "Ayse@Ornek.Test", password: "Guvenli-Parola-7", acceptTerms: "on" };

describe("kayıt ve giriş", () => {
  it("kayıt olur, oturum açar, parolayı özetleyerek saklar", async () => {
    expect(await redirectOf(registerAction(IDLE, form({ ...registration, devam: "/odeme" })))).toBe("/odeme");
    expect(await getCurrentUser()).toMatchObject({ email: "ayse@ornek.test", role: "CUSTOMER", emailVerified: false });
    const user = await db.user.findUniqueOrThrow({ where: { email: "ayse@ornek.test" } });
    expect(user.passwordHash).toMatch(/^scrypt\$/);
    const token = cookieStore.get("ms_oturum")!.value;
    expect(await db.session.count({ where: { tokenHash: token } })).toBe(0); // Çerezdeki değer veritabanında düz hâliyle durmaz.
  });
  it("formdan gönderilen rol alanını yok sayar", async () => {
    await redirectOf(registerAction(IDLE, form({ ...registration, email: "hirsli@ornek.test", role: "ADMIN" })));
    expect((await db.user.findUniqueOrThrow({ where: { email: "hirsli@ornek.test" } })).role).toBe("CUSTOMER");
  });
  it("aynı e-postayla ikinci hesabı reddeder", async () => {
    const user = await createUser();
    expect(await registerAction(IDLE, form({ ...registration, email: user.email.toUpperCase() }))).toMatchObject({ ok: false, fieldErrors: { email: expect.stringContaining("hesap var") } });
  });
  it("yanlış parola, bilinmeyen e-posta ve kapalı hesap aynı yanıtı alır", async () => {
    const [user, closed] = await Promise.all([createUser(), createUser("CUSTOMER", { isActive: false })]);
    const attempts = await Promise.allSettled([authenticate(user.email, "yanlis"), authenticate("yok@ornek.test", PASSWORD), authenticate(closed.email, PASSWORD)]);
    expect(new Set(attempts.map((attempt) => (attempt as PromiseRejectedResult).reason.message))).toEqual(new Set(["E-posta veya parola hatalı."]));
  });
  it("yöneticiyi panele, site dışı dönüş adresini hesaba yönlendirir", async () => {
    const [admin, user] = await Promise.all([createUser("ADMIN"), createUser()]);
    expect(await redirectOf(loginAction(IDLE, form({ email: admin.email, password: PASSWORD })))).toBe("/yonetim");
    expect(await redirectOf(loginAction(IDLE, form({ email: user.email, password: PASSWORD, devam: "https://kotu.example" })))).toBe("/hesabim");
  });
  it("art arda yanlış parolada hesabı geçici olarak durdurur", async () => {
    const user = await createUser();
    const wrong = form({ email: user.email, password: "yanlis-parola" });
    for (let index = 0; index < RATE_LIMITS.loginByAccount.limit; index += 1) await loginAction(IDLE, wrong);
    expect(await loginAction(IDLE, form({ email: user.email, password: PASSWORD }))).toMatchObject({ ok: false, message: expect.stringContaining("Çok fazla deneme") });
  });
});

describe("oturum", () => {
  it("süresi dolan veya hesabı kapatılan oturum geçersizdir", async () => {
    const user = await createUser();
    await signIn(user);
    expect((await assertUser()).id).toBe(user.id);
    await db.user.update({ where: { id: user.id }, data: { isActive: false } });
    await expect(assertUser()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await db.user.update({ where: { id: user.id }, data: { isActive: true } });
    await db.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await getCurrentUser()).toBeNull();
  });
  it("çıkış, oturumu sunucudan da siler", async () => {
    const user = await createUser();
    await signIn(user);
    expect(await redirectOf(logoutAction())).toBe("/");
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await getCurrentUser()).toBeNull();
  });
});

describe("e-posta doğrulama ve parola", () => {
  it("doğrulama bağlantısı bir kez çalışır, süresi dolan çalışmaz", async () => {
    const user = await createUser();
    expect(await verifyEmail(await issue(user.id, "EMAIL_VERIFICATION", new Date(Date.now() - 1)))).toBe(false);
    const token = await issue(user.id, "EMAIL_VERIFICATION");
    expect(await verifyEmail(token)).toBe(true);
    expect(await verifyEmail(token)).toBe(false);
  });
  it("doğrulama bağlantısı parola sıfırlayamaz", async () => {
    const user = await createUser();
    await expect(resetPassword(await issue(user.id, "EMAIL_VERIFICATION"), "Yeni-Parola-99")).rejects.toMatchObject({ code: "VALIDATION" });
  });
  it("sıfırlama aynı anda iki kez kullanılamaz ve bütün oturumları kapatır", async () => {
    const user = await createUser();
    await signIn(user);
    const token = await issue(user.id, "PASSWORD_RESET");
    const results = await Promise.allSettled([resetPassword(token, "Yeni-Parola-99"), resetPassword(token, "Baska-Parola-99")]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    await expect(authenticate(user.email, PASSWORD)).rejects.toThrow();
  });
  it("sıfırlama formu geçerli bağlantıyla girişe yönlendirir", async () => {
    const user = await createUser();
    const token = await issue(user.id, "PASSWORD_RESET");
    expect(await redirectOf(resetPasswordAction(IDLE, form({ token, password: "Yeni-Parola-99" })))).toContain("/giris");
    expect((await authenticate(user.email, "Yeni-Parola-99")).id).toBe(user.id);
  });
  it("hesabın var olup olmadığını sızdırmaz", async () => {
    const user = await createUser();
    const [known, unknown] = [await forgotPasswordAction(IDLE, form({ email: user.email })), await forgotPasswordAction(IDLE, form({ email: "yok@ornek.test" }))];
    expect(known).toEqual(unknown);
    expect(await db.authToken.count({ where: { userId: user.id, type: "PASSWORD_RESET" } })).toBe(1);
  });
  it("parola değişince yalnızca diğer oturumlar kapanır", async () => {
    const user = await createUser();
    await signIn(user);
    await signIn(user);
    expect(await changePasswordAction(IDLE, form({ currentPassword: "yanlis", password: "Yeni-Parola-99" }))).toMatchObject({ fieldErrors: { currentPassword: "Mevcut parola hatalı." } });
    expect(await changePasswordAction(IDLE, form({ currentPassword: PASSWORD, password: "Yeni-Parola-99" }))).toMatchObject({ ok: true });
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
    expect((await getCurrentUser())?.id).toBe(user.id);
  });
});
