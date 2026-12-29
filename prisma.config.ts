import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --conditions=react-server prisma/seed.ts",
  },
  // `prisma generate` bağlantı gerektirmez; bu yüzden değişken yoksa boş bırakılır.
  // Göçler tek oturum ister: havuzlu adres kullanan sağlayıcılar doğrudan adresi ayrıca verir (Neon: DATABASE_URL_UNPOOLED).
  datasource: { url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "" },
});
