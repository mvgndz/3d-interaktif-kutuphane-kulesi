import { db } from "@/lib/db";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" }, { headers });
  } catch (error) {
    logger.error("Sağlık denetimi: veritabanına ulaşılamadı", { error });
    return Response.json({ status: "error" }, { status: 503, headers });
  }
}
