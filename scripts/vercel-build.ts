import { execSync } from "node:child_process";

/**
 * Vercel derlemesi (vercel.json → buildCommand). Önce site derlenir, sonra bekleyen göçler uygulanır:
 * derleme başarısızsa veritabanına dokunulmaz, göç başarısızsa yeni sürüm yayına çıkmaz.
 * Önizleme yayınları canlı veritabanını değiştirmez; göç yalnızca üretim yayınında çalışır.
 */
export type BuildPlan = { error?: string; commands: string[]; note?: string };

export function planBuild(env: Record<string, string | undefined>): BuildPlan {
  const isProduction = env.VERCEL_ENV === "production";
  if (!isProduction) return { commands: ["next build"], note: "Önizleme yayını: veritabanı göçleri atlandı." };
  if (!env.DATABASE_URL) {
    return { commands: [], error: "DATABASE_URL yok. Vercel projesinde Storage sekmesinden Neon'u ekleyip projeye bağlayın, sonra yeniden yayınlayın (docs/vercel.md, 2. adım)." };
  }
  return { commands: ["next build", "prisma migrate deploy", ...(env.SEED_SAMPLE_CATALOG === "true" ? ["prisma db seed"] : [])] };
}

function main() {
  const { error, commands, note } = planBuild(process.env);
  if (error) {
    console.error(`\n${error}\n`);
    process.exit(1);
  }
  if (note) console.log(note);
  for (const command of commands) execSync(`npx --no-install ${command}`, { stdio: "inherit" });
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("scripts/vercel-build.ts")) main();
