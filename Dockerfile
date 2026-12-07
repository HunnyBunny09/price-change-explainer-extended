# Production image (PR-1): builds the Nuxt app and runs the production server (not the dev server).
# Node.js 24 LTS. Runs as the unprivileged 'node' user. Data lives on the /data volume.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production PORT=3000 NUXT_DB_PATH=/data/app.sqlite \
    NUXT_LEGACY_EXPORTS_DIR=/legacy/exports NUXT_LEGACY_COMPANY_DIR=/legacy/company_files
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --no-audit --no-fund --ignore-scripts && npm cache clean --force
COPY --from=build /app/.output ./.output
COPY server/lib ./server/lib
COPY server/db/migrations ./server/db/migrations
COPY prompts ./prompts
COPY scripts ./scripts
RUN mkdir -p /data /backups && chown node:node /data /backups
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", ".output/server/index.mjs"]
