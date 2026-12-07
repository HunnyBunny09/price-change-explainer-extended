# Architecture and data flow

![Architecture](docs/architecture.png)

(Source: `docs/architecture.dot`; rebuild with `dot -Tpng -Gdpi=120 docs/architecture.dot -o docs/architecture.png`.)

## From the legacy system (read only) and what is new
| Legacy file (never changed; no database connection) | Imported into | Used for |
|---|---|---|
| `SE16_LFA1.txt` | `vendors` | suppliers and supplier accounts |
| `SE16_MARA.txt` | `materials` | items |
| `SAP_EXPORT_BOM.csv` | `bom` | product structure |
| `SAP_EXPORT_COSTED_BOM.csv` | `costed_bom`, `costed_totals` | SAP's cost today; check of our re-costing |
| `SAP_EXPORT_PRICE_CONDITIONS.csv` | `sap_prices` | which supplier supplies which item; current prices |
| `SE16_TCURR.txt` | `fx_rates` | exchange rates |
| `company_files/Old Product Bom/*.xlsx` | `old_bom`, `old_bom_totals` | last year's cost |

New: the Nuxt app (pages in `app/`, server routes in `server/api/`), its SQLite database (`submissions`, `users`,
`audit_log`, `ai_calls`, `import_runs`, `import_flags`), the export file for SAP, the prompts, tests and scripts.

## The path of one submission
| Step | What happens | File |
|---|---|---|
| 1 | Supplier signs in; session cookie sealed with `NUXT_APP_SECRET` | `server/api/auth/login.post.ts` |
| 2 | Form lists only the supplier's items (SAP info records of the vendor in the session) | `server/api/supplier/items.get.ts`, `app/pages/supplier.vue` |
| 3 | Submission validated in the page and on the server; previous price and % change computed; >30 % flagged; duplicate refused; audit `submit` | `shared/schemas.ts`, `server/api/supplier/submissions.post.ts`, `server/lib/submissions.mjs` |
| 4 | Item manager sees the queue, approves or rejects with a reason; audit `approve`/`reject` and `price_change` (old -> new) | `server/api/manager/*`, `app/pages/manager.vue` |
| 5 | Approved prices exported for SAP; audit `export_for_sap`; the item manager keys them into SAP; the next SAP export is imported again | `server/lib/sapExport.mjs`, `server/lib/importer.mjs` |
| 6 | Procurement re-costs a product as of a date: SAP's rule, approved submission per supplier from its effective date, rounding adjustment so that it matches SAP before submissions | `server/lib/costing.mjs`, `server/api/procurement/recost.post.ts` |
| 7 | AI answer: evidence = changed items and their submissions (S-ids); limits and daily cap checked; model called on the server; answer validated; call logged | `server/lib/ai.mjs`, `server/api/procurement/explain.post.ts` |
| 8 | Page shows the figures (from code), each supplier's submission with reason, date and status, and the AI words | `app/pages/procurement.vue` |

## Endpoints and who may call them
| Endpoint | Roles |
|---|---|
| `GET /api/health` | anyone (no data) |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | anyone / signed in |
| `GET /api/supplier/items`, `GET/POST /api/supplier/submissions` | supplier (own company only) |
| `GET /api/manager/queue`, `GET /api/manager/decided`, `POST /api/manager/submissions/:id/decision`, `POST /api/manager/export` | item_manager |
| `GET /api/procurement/products`, `POST /api/procurement/recost`, `POST /api/procurement/explain` | procurement, item_manager |
| `GET/POST /api/admin/users`, `PATCH /api/admin/users/:id`, `GET /api/admin/vendors`, `POST /api/admin/import` | admin |
| `GET /api/admin/audit` | admin, item_manager (read only; no route edits it) |

## How the legacy system stays in step (without writing to it)
SAP remains the system of record. This system only reads SAP's exports. Approved prices leave as
`SAP_PRICE_UPDATE_<date>.csv` (vendor, material, price, currency, per, valid from, submission, approver, reason) in
SAP's own column order. The item manager or SAP key user enters them in SAP (ME12, condition PB00). The next SAP export
is imported again (start-up, admin page or `npm run import`), and the procurement page's check shows whether our
re-costing still matches SAP. Approved submissions stay in our database as the record of **why**.

## Protection points
- **AI key:** environment variable read through `runtimeConfig` (server only), used in `server/lib/ai.mjs`; never in
  the browser, the repository or the logs.
- **Supplier text cannot steer the AI:** sent as JSON data with an instruction that it is untrusted; instruction-like
  text is withheld in `buildEvidence()`; `validate()` keeps only citations to the item's own submissions whose quotes
  are in the submitted text.
- **Access:** `requireRole()` on every route; supplier id from the session; disabled accounts refused at once.
- **Settings:** all from environment variables (`.env` for `npm start` via `--env-file-if-exists`, `env_file` in Docker).
- **Legacy files:** opened read only; mounted read only in Docker.
