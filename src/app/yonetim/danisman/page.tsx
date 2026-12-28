import type { Metadata } from "next";
import { RangeFilter } from "@/components/admin/range-filter";
import { AdminHeader, DataTable, Panel, StatTile } from "@/components/admin/ui";
import { Alert } from "@/components/ui/feedback";
import type { ChatOutcome } from "@/generated/prisma/enums";
import { isGeminiConfigured } from "@/lib/env";
import { parseRange } from "@/modules/admin/range";
import { getChatStats } from "@/modules/admin/stats";
import { requirePermission } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Danışman kullanımı" };
const OUTCOMES: Record<ChatOutcome, string> = { MODEL: "Gemini yanıtladı", CACHE: "Önbellekten yanıt", FAQ: "Hazır bilgi (SSS)", NO_MATCH: "Katalogda eşleşme yok", LIMITED: "Sınıra takıldı", ERROR: "Gemini hatası, katalogla yanıt" };
const count = (value: number) => value.toLocaleString("tr-TR");

export default async function AdviserUsagePage({ searchParams }: PageProps<"/yonetim/danisman">) {
  await requirePermission("reports:view");
  const range = parseRange(await searchParams);
  const { outcomes, errors } = await getChatStats(range);
  const sum = (key: "count" | "inputTokens" | "outputTokens") => outcomes.reduce((total, row) => total + row[key], 0);
  const messages = sum("count");
  const withoutModel = messages - (outcomes.find((row) => row.outcome === "MODEL")?.count ?? 0);
  return (
    <>
      <AdminHeader title="Danışman kullanımı">Mesaj metinleri saklanmaz; yalnızca sayılar tutulur.</AdminHeader>
      {!isGeminiConfigured() && <Alert tone="warning" className="mb-6" title="Gemini anahtarı tanımlı değil">Danışman şu anda yalnızca katalog aramasıyla yanıt veriyor. Açmak için sunucuda GEMINI_API_KEY değişkenini tanımlayın.</Alert>}
      <RangeFilter basePath="/yonetim/danisman" range={range} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Mesaj" value={count(messages)} />
        <StatTile label="Gemini’siz yanıtlanan" value={messages > 0 ? `%${Math.round((withoutModel / messages) * 100)}` : "%0"} />
        <StatTile label="Girdi token’ı" value={count(sum("inputTokens"))} />
        <StatTile label="Çıktı token’ı" value={count(sum("outputTokens"))} />
      </div>
      <DataTable
        caption="Yanıt türüne göre kullanım"
        empty="Bu aralıkta mesaj yok."
        rows={outcomes.map((row) => ({ ...row, id: row.outcome }))}
        columns={[
          { label: "Yanıt", cell: (row) => OUTCOMES[row.outcome] },
          { label: "Mesaj", align: "right", cell: (row) => count(row.count) },
          { label: "Girdi token’ı", align: "right", cell: (row) => count(row.inputTokens) },
          { label: "Çıktı token’ı", align: "right", cell: (row) => count(row.outputTokens) },
          { label: "Ortalama süre", align: "right", cell: (row) => `${count(row.latency)} ms` },
        ]}
      />
      {errors.length > 0 && <Panel title="Hatalar" className="mt-6"><ul className="space-y-1">{errors.map((error) => <li key={error.code}><b className="tabular-nums">{error.count}</b> kez {error.code}</li>)}</ul></Panel>}
    </>
  );
}
