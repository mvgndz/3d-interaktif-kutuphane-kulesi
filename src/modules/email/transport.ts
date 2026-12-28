import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { getEnv, isMailConfigured } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export type Mail = { to: string; subject: string; html: string; text: string };

/** Gönderim kapalıyken kullanıcıya "gönderdik" denmez. Geliştirmede ileti günlüğe yazılır. */
export function assertMailAvailable(): void {
  if (!isMailConfigured() && getEnv().NODE_ENV === "production") {
    throw new AppError("NOT_CONFIGURED", "E-posta gönderimi şu anda kapalı. Lütfen daha sonra yeniden deneyin.");
  }
}

let transporter: Transporter | undefined;

function getTransporter(): Transporter {
  const env = getEnv();
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    requireTLS: env.SMTP_PORT === 587, // Parola şifresiz bağlantıdan gönderilmesin.
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

/** E-posta hatası ana işlemi (sipariş, kayıt) bozmaz; günlüğe yazılır ve `false` döner. */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!isMailConfigured()) {
    if (getEnv().NODE_ENV === "development") {
      logger.info(`SMTP tanımlı değil, e-posta yalnızca burada gösteriliyor → ${mail.to} | ${mail.subject}\n${mail.text}`);
    } else {
      logger.warn("SMTP tanımlı değil, e-posta gönderilmedi", { subject: mail.subject });
    }
    return false;
  }
  try {
    await getTransporter().sendMail({ from: getEnv().MAIL_FROM, ...mail });
    return true;
  } catch (error) {
    logger.error("E-posta gönderilemedi", { subject: mail.subject, error });
    return false;
  }
}
