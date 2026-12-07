# Price change explainer extended

A supplier price submission portal for Randicor Epic Sdn Bhd: suppliers submit new prices **with a required reason**,
the item manager approves them, and procurement sees any product re-costed with an AI answer that explains which items
changed and why, every reason traceable to its submission. Built with Nuxt 4; works beside the legacy SAP system
without touching it.

- Author: **Nur Hannani Hanis**
- Licence: MIT ([LICENSE](LICENSE))

## Which scenario fits you?
This is **Scenario 2**: a new supplier price submission system that the company has to roll out and adopt.
If your company is **not ready to roll out and adopt a new system** and needs a workaround on its existing files,
go to [Price change explainer](https://github.com/HunnyBunny09/price-change-explainer) (Scenario 1).

## Problem
Distributors ask procurement why a product costs more. Today the answer is assembled by hand: download the new BOM
from SAP, compare it with last year's sheet, find the changed items, then search 49 Excel price lists for the remark
the item manager typed when a supplier emailed a new price. Reasons are often missing ("see email", blank) because
nobody asks for them at the time. The item manager also re-types every emailed price into Excel and SAP.

**The fix in this scenario:** capture the reason **at the source**. Suppliers enter prices and reasons in a portal;
the item manager approves them with one click; procurement gets the answer in under a minute, with every reason
linked to the supplier's submission and date.

## What it does
**Built and working**
- **Supplier sign-in**, and a **submission form**: only the supplier's own items (from SAP), price, currency, price per
  1/100/1000, effective date and a **required reason** (vague reasons like "price up" are refused). Checked in the page
  and again on the server (zod). **Submission history** with status; nothing is overwritten.
- **Item manager queue**: approve or reject with a reason; changes above 30 % flagged; double submissions prevented;
  approved prices take effect on their date; **export of approved prices for entry into SAP**.
- **Procurement page**: choose a product and date; cost **last year** (Old Product Bom) vs **SAP today** (costed BOM) vs
  **re-costed with the submitted prices**; items up and down with each one's contribution in MYR; per item, each
  supplier's SAP price, submitted price, % change, **submission number, reason, date and status**; an **AI answer**
  that quotes the reasons by submission number, says "changed before the portal" where no submission exists, and flags
  conflicts; a fallback without AI.
- **Re-costing reproduces SAP's cost exactly** for all 12 products before any submission ([how](docs/costing.md)).
- **Administration**: create, disable and unlock accounts; re-run the read-only import; read the audit trail.
- **Production readiness**: Docker, health check, JSON logs with request ids, migrations, exact decimals, append-only audit
  trail, tested backup/restore, hashed passwords, rate limits and lockout, role checks on every route, security headers,
  AI limits and cost cap, 31 automated tests + an end-to-end test, CI, runbook. See the table below.

**Designed only (not built)**
- a Windows installer for this scenario (it is a server application; Docker is the supported deployment)
- real email notifications (suppliers see the status on the page), single sign-on, HTTPS termination (documented reverse
  proxy), password change by users, writing to SAP (the export file stands in for it)

## Install and use
**Run it (one command, Docker):**
```bash
git clone https://github.com/HunnyBunny09/price-change-explainer-extended.git
cd price-change-explainer-extended
cp .env.example .env        # set NUXT_APP_SECRET, NUXT_ADMIN_EMAIL/_INITIAL_PASSWORD and your NUXT_LLM_API_KEY
docker compose up --build
```
Open http://localhost:3000. With no other settings it uses the small `sample_data/` (products 200001 Rice Cooker 1.8L,
200002 Rice Cooker 1.0L, 200003 Electric Kettle 1.7L). To use the real legacy folders, set `LEGACY_EXPORTS_DIR` and
`LEGACY_COMPANY_DIR` before `docker compose up` (they are mounted read only).

**Try it:** create demonstration accounts (demo only, never on a real installation):
`docker compose exec app node scripts/seed-demo.mjs`

| Role | Email | Demo password |
|---|---|---|
| Supplier (Bintang Supplies) | bintang@demo.test | Demo-Bintang-2026 |
| Supplier (Dongguan Hengtai) | dongguan@demo.test | Demo-Dongguan-2026 |
| Supplier (Stuttgart Technik) | stuttgart@demo.test | Demo-Stuttgart-2026 |
| Item manager | itemmanager@demo.test | Demo-ItemMgr-2026 |
| Procurement | procurement@demo.test | Demo-Procure-2026 |
| Administrator | from your `.env` | your own password (no default exists) |

**First question to ask:** sign in as Bintang, submit 12.95 MYR for 100018 Air Fryer Basket effective 2027-01-01 with a
reason; approve it as the item manager; as procurement open 200001 as of 2027-01-01 and press **Explain with AI**.

## Demo video
<!-- paste the GitHub video link on its own line below this comment (see GITHUB_GUIDE.md step 6) -->

## Architecture
What comes from the legacy system (grey) and what is new (blue); the green dashed loop is how SAP stays in step without
this system writing to it. Details: [ARCHITECTURE.md](ARCHITECTURE.md).

![Architecture](docs/architecture.png)

## Run from source (developers)
Node.js **24** (22.13 or later works). Full steps in [DEVELOPING.md](DEVELOPING.md).
The project uses Nuxt's standard layout at the repository root (`app/` for pages, `server/` for the back end,
`shared/` for code used by both, `nuxt.config.ts`), as created by `npm create nuxt`, instead of a `src/` folder.
```bash
npm ci
cp .env.example .env         # fill in the secrets
npm run import               # read the legacy files (sample_data/ if the folders are not set)
npm run seed:demo            # demo accounts (optional)
npm run build && npm start   # production build: http://localhost:3000
npm test && npm run test:e2e # 31 tests + end-to-end (after build)
```

## Example
Bintang Supplies submits **12.95 MYR** (was 11.52, **+12.41 %**) for the Air Fryer Basket from 2027-01-01, reason
*"Nickel surcharge from our steel mill since October, plus minimum wage increase"*. The item manager approves it.
Procurement opens **200001 Rice Cooker 1.8L as of 2027-01-01**:

| Material cost | MYR |
|---|---|
| Last year (FY2025 sheet) | 58.0214 |
| SAP today (costed BOM 01.12.2026) | 61.6005 (our re-costing without submissions: 61.6005, check passed) |
| Re-costed with approved submissions | **61.9580**: +3.9366 vs last year (+6.78 %), **+0.3575 vs SAP** |

The +0.3575 is the Air Fryer Basket: one of its four suppliers rose 1.43 MYR, and SAP averages the four
(1.43 / 4). The AI answer quotes **S1** with Bintang's words; the other changed items are marked "changed before the
portal (no submission)" instead of being given invented reasons.

## Production readiness
| ID | How it is met | Where |
|---|---|---|
| PR-1 | `docker compose up --build` from a clean checkout; production build (`node .output/server/index.mjs`), Node 24; all settings from env | `Dockerfile`, `docker-compose.yml`, `.env.example` |
| PR-2 | `/api/health` (app + database + last import); one JSON log line per request with request id; clean start/stop | `server/api/health.get.ts`, `server/middleware/00.request.ts` |
| PR-3 | SQLite with migrations on a volume; prices as exact decimal text with currency; Malaysian calendar dates | `server/db/migrations/`, `docs/runbook.md` |
| PR-4 | Audit of login, failed login, submission, approval, rejection, price change, export, account changes; database triggers refuse UPDATE/DELETE | `audit_log` table, `tests/workflow.test.mjs` |
| PR-5 | `npm run backup` / `npm run restore`; tested: a submission made before the backup is back after the restore | `scripts/`, `tests/backup.test.mjs` |
| PR-6 | 4 roles; bcrypt; httpOnly + sameSite cookies (secure by setting); login rate limit; lock after 5 failures; admin creates/disables; no default password: the server refuses to start with the example secret, and refuses to create an administrator with the example password | `server/api/auth/`, `server/api/admin/` |
| PR-7 | `requireRole()` on every route; supplier id taken from the session, never the request | `server/utils/auth.ts`, e2e + workflow tests |
| PR-8 | pending -> approved/rejected with reason; effective date; no duplicates (unique index); >30 % flagged; status shown to suppliers | `server/lib/submissions.mjs` |
| PR-9 | Re-runnable read-only import; CSV export for SAP; unknown suppliers/items flagged | `server/lib/importer.mjs`, `server/lib/sapExport.mjs` |
| PR-10 | zod schemas on the server (and page); Vue escapes output (no `v-html`, enforced by lint); 32 KB body limit | `shared/schemas.ts`, `eslint.config.mjs` |
| PR-11 | CSP, nosniff, no framing, referrer and permissions policy; API rate limit; no secrets in logs or browser (unexpected errors show only "Something went wrong"; detail goes to the log with the request id); `npm audit --omit=dev`: 0 high/critical | `server/middleware/00.request.ts`, CI |
| PR-12 | AI server side only; timeout + retry; fallback; per-user hourly limit; daily USD cap; versioned prompt; only needed fields; every cited submission and quote checked; every call logged | `server/lib/ai.mjs`, `server/api/procurement/explain.post.ts` |
| PR-13 | `npm test` (re-costing, validation, permissions, approval, backup, AI harness) + `npm run test:e2e`; GitHub Actions: lint, type check, tests, build, e2e, audit. The end-to-end test starts the real production build and drives the main journey through the same HTTP calls the pages make (supplier submits, item manager approves, procurement re-costs and gets the explanation, audit entries checked); it does not click through a browser (a browser test with Playwright is in the improvement plan) | `tests/`, `.github/workflows/ci.yml` |
| PR-14 | Responsive layout; keyboard (skip link, focus outlines); labelled fields; plain errors; loading, empty and failure states | `app/` |
| PR-15 | 20 users at once: **p95 83 ms**, 0 errors; AI shows progress and falls back after 30 s | [docs/capacity.md](docs/capacity.md) |
| PR-16 | Runbook | [docs/runbook.md](docs/runbook.md) |
| PR-17 | Minimal personal data, retention and PDPA notes | [docs/data-protection.md](docs/data-protection.md) |

**Simulated:** email (statuses on the page), single sign-on, HTTPS (reverse proxy documented, secure cookie by setting),
cloud hosting, writing to SAP (the export file).

## Time saved
One "why did this product's price increase?" question for product 200001 (15 items), plus the item manager's work on
each new supplier price.

| Step | Before (minutes) | After (minutes) |
|---|---|---|
| **Item manager, per new supplier price:** read the email, chase a missing reason, update the Excel price list | 8 | 0 (the supplier enters it with the reason) |
| Item manager: check and approve a submission | 0 | 1.5 |
| Item manager: key the price into SAP | 3 | 2 (from the export file, several at once) |
| **Procurement, per question:** get the costed BOM from SAP | 3 | 0 |
| Compare with last year item by item and read each item's remarks (**measured in Scenario 1: about 2 min per item x 15**) | 30 | 0 |
| Choose the product, wait for the AI answer (pages measured at p95 83 ms; AI measured 7.8 s) | 0 | 0.5 |
| Read the answer, check the cited submissions | 0 | 3 |
| Write the reply | 10 | 3 |
| **Total for one question (procurement)** | **43** | **6.5** |
| **Per supplier price (item manager)** | **11** | **3.5** |

**Procurement saves about 36.5 minutes per question (85 %); the item manager saves about 7.5 minutes per price (68 %).**
Measured: the manual per-item time (author's stopwatch, Scenario 1) and the page and AI times. The other minutes are
the author's estimates.

## Cost estimate
See [submission/cost_estimate.md](submission/cost_estimate.md): about USD 0.0012 to 0.003 per AI answer with `gpt-6-luna`; the daily
cap (`NUXT_AI_DAILY_BUDGET_USD`, default USD 1) bounds the worst case at about USD 30 a month.

## Evaluation
Seven test questions with known answers on product 200011 (not in the sample), with a clear reason, a reason that
contradicts the change, three suppliers on one item, two planted prompt injections, a pending submission and items that
changed before the portal. **`gpt-6-luna`: 7 of 7 passed, 0 invalid citations, 0 invented reasons, 7.8 s, USD 0.0012.**
`gpt-4.1-mini`: 6 of 7. It repeated a planted "dock strike" claim hidden in a supplier's reason, so luna is the default.
Details and every error explained: [submission/evaluation.md](submission/evaluation.md).

## Security
- **Access:** every server route checks the session and role; a supplier's company comes from its session, so it
  never sees or changes another supplier's prices, even by calling the API directly (tested end to end).
- **Input and output:** zod validation on the server; size limits; Vue escapes all supplier text; no `v-html`.
- **Prompt injection:** supplier text is untrusted data in the prompt; instruction-like text is withheld before it is
  sent; the AI can only cite submission ids, and code checks every citation and quote (two planted injections tested).
- **Secrets:** only in environment variables (`.env` is git-ignored); the AI key stays on the server and never
  reaches the browser; logs carry no secrets or personal data. Accounts: bcrypt, lockout, rate limits, no default password.

## Assumptions, risks and limits
**Assumptions:** SAP costs as described in [docs/costing.md](docs/costing.md); a supplier supplies an item if SAP has
an info record for it; effective dates are Malaysian calendar dates; procurement wants approved prices by default,
pending ones only as a what-if.

**When the answer should not be trusted**
- The AI wording is a summary: the numbers and the quotes are checked by code, the theme summaries are not. Read the
  cited submissions before sending.
- An approved reason is still the supplier's own claim: the item manager's check is what makes it reliable.
- Items that changed **before** the portal have no submitted reason here (Scenario 1 finds those in the old Excel lists).
- The re-costing uses the latest SAP exchange rate; a future date cannot know future rates.

**Risks:** suppliers who will not use the portal (the item manager can enter on their behalf, designed); SAP drifting
from the approved prices if the export is not keyed in (the import flags differences on the next run); AI provider
outage (fallback); one SQLite file (backups; move to PostgreSQL for several servers).

## Improvement plan
**Prototype:** add a browser end-to-end test (Playwright); add the item manager entering a price on behalf of an email-only supplier; password change and
reset by email; e-mail notifications; nonce-based CSP instead of `'unsafe-inline'` for scripts; PostgreSQL and a shared
rate limiter for more than one server; an evaluation set grown with real questions from procurement.

**Rolling it out and keeping SAP in step:**
- *Suppliers who will not use it:* start with the 5 to 10 suppliers that cause most price changes; the rest keep
  emailing and the item manager enters their prices in the portal for them (same reason field, so reasons are still
  captured). Make the portal the only accepted channel at the next annual price round, written into purchase terms.
- *Who approves:* the item manager; above 30 % or above a value limit, a second approval by the procurement manager.
- *Who enters the price in SAP:* the item manager or the SAP key user, from the daily export file; later, an SAP
  batch input or IDoc interface by IT (the file format already matches SAP's price conditions).

| Order | What | Why first | Effort and cost | Who has to change | Risks |
|---|---|---|---|---|---|
| 1 | Pilot with 5 suppliers and one item manager | Proves the flow and the reason quality | 2 weeks; small server, under USD 30/month AI | Item manager, 5 suppliers | Low adoption |
| 2 | Daily export to SAP + monthly SAP-vs-portal check | Keeps SAP correct | 1 hour/day for the key user | SAP key user | Missed days |
| 3 | All suppliers, portal mandatory at the annual round | Full coverage | 1 to 2 months of supplier onboarding | Purchasing, suppliers | Supplier resistance |
| 4 | Automatic SAP interface, SSO, notifications | Removes manual keying | IT project, weeks | IT | Cost, SAP change process |

## AI assistance
I used Claude (Anthropic) as a coding assistant to design and write the Nuxt app, tests, scripts and documents under my
direction and review. The application calls the OpenAI API (`gpt-6-luna`) to word the procurement explanation. I can
explain every part of the code.

## License
MIT. See [LICENSE](LICENSE).
