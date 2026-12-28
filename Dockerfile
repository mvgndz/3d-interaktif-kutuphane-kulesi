# syntax=docker/dockerfile:1

FROM node:22-slim AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# "postinstall" Prisma istemcisini de üretir.
RUN npm ci --no-audit --no-fund

FROM deps AS source
COPY . .

# Göç, örnek katalog, yönetici oluşturma ve CSV içe aktarma komutları bu imajla çalışır.
FROM source AS tools
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

FROM source AS builder
# Derleme sır veya veritabanı istemez; bütün ayarlar çalışma anında okunur.
RUN BUILD_STANDALONE=true npm run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 UPLOAD_DIR=/data/uploads
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
RUN mkdir -p /data/uploads .next/cache && chown -R node:node /data .next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
