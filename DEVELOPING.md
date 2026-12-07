# Developing

## Requirements
Node.js **24** (22.13+ works; the database uses Node's built-in `node:sqlite`, no native build). Docker for the
production deployment. Windows, macOS or Linux.

## Get the code and run it
```bash
git clone https://github.com/HunnyBunny09/price-change-explainer-extended.git
cd price-change-explainer-extended
npm ci                       # .npmrc sets legacy-peer-deps
cp .env.example .env         # Windows: copy .env.example .env ; then fill in the secrets
npm run import               # legacy files -> database (uses sample_data/ when the folders are not set)
npm run seed:demo            # demonstration accounts (dev only)
npm run dev                  # development server with hot reload, http://localhost:3000
npm run build && npm start   # production build
```
Point `NUXT_LEGACY_EXPORTS_DIR` / `NUXT_LEGACY_COMPANY_DIR` at the legacy system's `exports` and `company_files`, or
leave the defaults to use `sample_data/` (cut by `npm run sample -- <exports> <company_files>`).

## Tests (no AI key, no cost)
```bash
npm test             # vitest: re-costing, validation, permissions, approval flow, audit, export, backup/restore, AI harness
npm run build && npm run test:e2e   # end-to-end on the production build with a temporary database
npm run lint && npm run typecheck
```
CI (`.github/workflows/ci.yml`) runs all of these, `npm audit --omit=dev --audit-level=high`, a secrets check and a
Docker build on every push.

## Measurements
```bash
npm run evaluate -- gpt-6-luna gpt-4.1-mini   # AI test set, needs NUXT_LLM_API_KEY; writes submission/evaluation_results.*
npm run loadtest -- http://127.0.0.1:3000 20 30   # start the server with NUXT_API_RATE_PER_MIN / NUXT_LOGIN_RATE_PER_MIN raised
```

## Working rules
Branch + pull request; small commits; never commit `.env`, keys or company files; run the checks above before
pushing. Schema changes are new files in `server/db/migrations/` (never edit an applied one). Prompt changes are a new
file `prompts/procurement_vN.md` plus `PROMPT_VERSION` in `server/lib/ai.mjs`, followed by `npm run evaluate`.

## Where things live
| To change | Edit |
|---|---|
| Pages | `app/pages/*.vue`, layout `app/layouts/default.vue`, styles `app/assets/main.css` |
| Validation rules | `shared/schemas.ts` (used by page and server) |
| Permissions | `server/utils/auth.ts` and each route's `requireRole(...)` |
| Workflow (submit, approve, flag limit) | `server/lib/submissions.mjs` |
| Costing rule | `server/lib/costing.mjs`, `docs/costing.md` |
| Legacy file reading, import | `server/lib/legacy.mjs`, `server/lib/importer.mjs` |
| SAP export format | `server/lib/sapExport.mjs` |
| AI prompt, evidence, checks, model call | `prompts/`, `server/lib/ai.mjs`; limits in `server/api/procurement/explain.post.ts` |
| Database schema | `server/db/migrations/` |
| Headers, logs, rate limits | `server/middleware/00.request.ts`, `server/utils/log.ts`, `server/utils/rateLimit.ts` |
| Deployment | `Dockerfile`, `docker-compose.yml`, `docs/runbook.md` |
