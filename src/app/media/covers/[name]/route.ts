import { errorResponse } from "@/lib/api";
import { readCover } from "@/modules/media/covers";

export async function GET(_request: Request, { params }: RouteContext<"/media/covers/[name]">) {
  const file = await readCover((await params).name);
  if (!file) return errorResponse(404, "NOT_FOUND", "Görsel bulunamadı.");
  return new Response(new Uint8Array(file), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "CDN-Cache-Control": "max-age=31536000", "X-Content-Type-Options": "nosniff" },
  });
}
