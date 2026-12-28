import { assertSameOrigin, handleApi, readJson } from "@/lib/api";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { clientIpFrom } from "@/lib/request";
import { getCurrentUser } from "@/modules/auth/session";
import { chatRequestSchema } from "@/modules/chatbot/schemas";
import { chat } from "@/modules/chatbot/service";

export const maxDuration = 40;

export function POST(request: Request) {
  return handleApi("chat", async () => {
    assertSameOrigin(request, getEnv().APP_URL);
    const parsed = chatRequestSchema.safeParse(await readJson(request, 64_000));
    if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues[0]?.message ?? "Mesaj okunamadı.");
    const user = await getCurrentUser();
    const reply = await chat(parsed.data, { ip: clientIpFrom(request.headers), userId: user?.id ?? null });
    return Response.json(reply, { headers: { "Cache-Control": "no-store" } });
  });
}
