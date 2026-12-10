# Multi-stage (Fase 4D): Tesseract/OCR vive SOLO nell'immagine worker.
# api / watcher / scheduler non fanno OCR → immagine più piccola e superficie ridotta.
#
#   base   → deps + prisma client + sorgenti (toolchain nativa, NIENTE Tesseract)
#   api    → base, nessun pacchetto OCR (default per api/watcher/scheduler)
#   worker → base + Tesseract (engine OCR locale)
#
# Il compose seleziona il target per servizio (build.target). Senza --target il default
# è l'ultimo stage (worker), che include tutto → fallback sicuro.

FROM node:20-alpine AS base
WORKDIR /app

# Toolchain per i moduli nativi (sharp, ecc.). NON include Tesseract.
RUN apk add --no-cache python3 make g++

# Dipendenze
COPY package*.json ./
RUN npm install --omit=dev

# Schemi Prisma + generazione di ENTRAMBI i client
COPY prisma ./prisma
RUN npx prisma generate --schema=prisma/schema_system.prisma
RUN npx prisma generate --schema=prisma/schema_tenant.prisma

# Sorgenti e script
COPY src ./src
COPY scripts ./scripts
# Bundle template starter (usato da prisma/seed-starter.js per il donor template_library)
COPY seed ./seed
# Pack di skill/categorie (SKILL_PACK=ro-RO|es-ES): rigenera categorie e prompt dal pack scelto.
# Vuoto = pack PA Italia già presente nei sorgenti.
ARG SKILL_PACK=
RUN if [ -n "$SKILL_PACK" ]; then node scripts/generate-skill-pack.js "src/services/skills/packs/${SKILL_PACK}.json"; fi

# Directory uploads (fallback storage locale / temp OCR)
RUN mkdir -p /app/uploads

EXPOSE 3001

# ── Target API (anche watcher/scheduler: nessun OCR) ───────────────────────────
FROM base AS api
# Migrazione schema (senza --accept-data-loss) poi avvio server.
# Il seed va eseguito separatamente UNA SOLA VOLTA con:
#   docker compose run --rm --profile init init
CMD ["sh", "-c", "sh scripts/migrate.sh && node src/index.js"]

# ── Target Worker — include Tesseract per l'OCR ────────────────────────────────
FROM base AS worker
RUN apk add --no-cache tesseract-ocr tesseract-ocr-data-ita tesseract-ocr-data-eng tesseract-ocr-data-ron tesseract-ocr-data-spa
CMD ["node", "src/index.js"]
