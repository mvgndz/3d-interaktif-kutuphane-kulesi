import { z } from "zod";
import { handleApi } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { id } from "@/lib/validation";
import { getParcels, getPicks, getTowerBook, getTowerBookBySlug } from "@/tower/adapters/picks";
import { getShelf, getShelfMates, loadBooks, searchTower } from "@/tower/adapters/shelves";
import { INTENTS } from "@/tower/adapters/picks-logic";

export const dynamic = "force-dynamic";

const slug = z.string().regex(/^[a-z0-9-]{1,200}$/);

const query = z.discriminatedUnion("tur", [
  /** Bir veya birkaç ize göre üç kitap. */
  z.object({ tur: z.literal("oneri"), iz: z.string().max(80).transform((value) => value.split(",")).pipe(z.array(z.enum(INTENTS)).min(1).max(4)) }),
  z.object({ tur: z.literal("surpriz"), kat: z.coerce.number().int().min(1).max(9), sira: z.coerce.number().int().min(0).max(49).default(0) }),
  z.object({ tur: z.literal("kitap"), kitap: id.optional(), ad: slug.optional() }).refine(({ kitap, ad }) => (kitap === undefined) !== (ad === undefined)),
  /** Katın rafındaki bütün kitaplar. */
  z.object({ tur: z.literal("raf"), kat: z.coerce.number().int().min(1).max(9) }),
  z.object({ tur: z.literal("ara"), q: z.string().trim().min(2).max(100) }),
  /** Aynı rafın öteki kitapları. */
  z.object({ tur: z.literal("benzer"), kitap: id }),
  /** Favoriler: verilen kitapların güncel fiyat ve stoğu. */
  z.object({ tur: z.literal("liste"), kitaplar: z.string().max(6000).transform((value) => value.split(",")).pipe(z.array(id).min(1).max(100)) }),
]);

/** 3D kuledeki deneyimlerin okuduğu kitaplar. Yalnızca yayındaki kitapları okur, hiçbir şey yazmaz. */
export function GET(request: Request) {
  return handleApi("kule", async () => {
    const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) throw new AppError("VALIDATION", "İstek okunamadı.");
    const reply = (body: object) => Response.json(body, { headers: { "Cache-Control": "no-store" } });
    if (parsed.data.tur === "oneri") return reply({ books: await getPicks([...new Set(parsed.data.iz)].toSorted()) });
    if (parsed.data.tur === "surpriz") return reply({ parcels: await getParcels(parsed.data.kat, parsed.data.sira) });
    if (parsed.data.tur === "raf") return reply({ books: await getShelf(parsed.data.kat) });
    if (parsed.data.tur === "ara") return reply(await searchTower(parsed.data.q));
    if (parsed.data.tur === "benzer") return reply({ books: await getShelfMates(parsed.data.kitap) });
    if (parsed.data.tur === "liste") return reply({ books: await loadBooks([...new Set(parsed.data.kitaplar)]) });
    const book = parsed.data.kitap === undefined ? await getTowerBookBySlug(parsed.data.ad!) : await getTowerBook(parsed.data.kitap);
    if (!book) throw new AppError("NOT_FOUND", "Bu kitap artık rafta değil.");
    return reply({ book });
  });
}
