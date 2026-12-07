# Runbook (PR-16)

For the operator who installs and runs the supplier price portal. Requirement IDs (PR-n) refer to the
production-ready specification in the course README.

## 1. Install
**With Docker (recommended for a server).** Docker Engine or Docker Desktop with Compose v2.
```bash
git clone https://github.com/HunnyBunny09/price-change-explainer-extended.git
cd price-change-explainer-extended
cp .env.example .env          # Windows: copy .env.example .env
# edit .env (section 2), then:
docker compose up --build -d
```
**Without Docker.** Node.js 24 LTS (22.13 or later also works).
```bash
npm ci
npm run build
npm start                     # production server; reads .env with --env-file-if-exists
```
The server listens on port 3000 (`PORT`). Put it behind a reverse proxy for HTTPS (section 3).

## 2. Configuration (all from environment variables, `.env.example` lists every one)
| Variable | Meaning |
|---|---|
| `NUXT_APP_SECRET` | Seals session cookies. 32+ random characters. Required in production |
| `NUXT_ADMIN_EMAIL`, `NUXT_ADMIN_INITIAL_PASSWORD` | First administrator, created once if none exists. There is no default password; change it after the first sign-in by creating your own admin and disabling this one |
| `NUXT_DB_PATH` | SQLite file (Docker: `/data/app.sqlite` on the `appdata` volume) |
| `NUXT_LEGACY_EXPORTS_DIR`, `NUXT_LEGACY_COMPANY_DIR` | The legacy system's export folder and company Excel folder (read only). In Docker set `LEGACY_EXPORTS_DIR` / `LEGACY_COMPANY_DIR` for the host folders; they are mounted read only |
| `NUXT_LLM_API_KEY`, `NUXT_LLM_MODEL`, `NUXT_LLM_TIMEOUT_MS` | AI service (server side only) |
| `NUXT_AI_DAILY_BUDGET_USD`, `NUXT_AI_PER_USER_PER_HOUR` | AI cost cap per day and limit per user |
| `NUXT_LARGE_CHANGE_PCT` | Changes above this % are flagged for the item manager (default 30) |
| `NUXT_API_RATE_PER_MIN`, `NUXT_LOGIN_RATE_PER_MIN` | Rate limits per IP address |
| `NUXT_SESSION_COOKIE_SECURE` | `true` when served over HTTPS |

Time zone rule (PR-3): effective dates are calendar dates in Malaysia time (Asia/Kuala_Lumpur); a price
applies from 00:00 Malaysian time on its effective date. All timestamps are stored and shown in UTC.

## 3. HTTPS (simulated in this project)
Run a reverse proxy (for example Caddy or nginx) in front of port 3000 with a certificate, forward
`X-Forwarded-For`, and set `NUXT_SESSION_COOKIE_SECURE=true`. Example Caddyfile:
```
prices.randicor.example { reverse_proxy 127.0.0.1:3000 }
```

## 4. Start, stop, status
| Action | Docker | Without Docker |
|---|---|---|
| Start | `docker compose up -d` | `npm start` |
| Stop (clean) | `docker compose down` | Ctrl+C |
| Status | `docker compose ps` and `curl http://localhost:3000/api/health` | `curl http://localhost:3000/api/health` |

`/api/health` returns `{"status":"ok","database":"ok",...}` with HTTP 200, or 503 when the database is not usable.
On start the server applies database migrations and, if the database has no legacy data yet, imports it.

## 5. Users
- Sign in as an administrator, open **Administration**, fill in **Create an account** (role; supplier
  accounts must be linked to a supplier from SAP). Give the initial password through a separate channel.
- **Disable** an account to remove access at once (the next request is refused). Disabled accounts are kept
  for the audit trail. **Unlock** an account locked after 5 failed sign-ins (it also unlocks itself after 15 minutes).
- Demonstration accounts (`npm run seed:demo`) are for demos and tests only. Never run it on a real installation.

## 6. Legacy data
- **Import again** after each new SAP export: Administration > **Run the import again** (or `npm run import`,
  or `docker compose exec app node scripts/import-legacy.mjs`). It only reads the files. Anything SAP does not
  know is listed as a flag, never dropped.
- **Keep SAP in step:** the item manager exports the approved prices (Approval queue > Export new approved prices)
  and keys them into SAP (ME12, condition PB00, valid-from date as in the file). The next SAP export brings them
  back in through the import. This system never writes to SAP.

## 7. Backup and restore (PR-5, tested by `tests/backup.test.mjs`)
**Backup** (safe while the server runs; uses SQLite `VACUUM INTO`):
```bash
npm run backup                                   # -> backups/app-<timestamp>.sqlite
docker compose exec app node scripts/backup.mjs /backups   # Docker: lands in ./backups on the host
```
Schedule it daily (Windows Task Scheduler or cron) and copy `backups/` off the machine. Keep 30 daily copies.

**Restore** (stop the server first):
```bash
npm run restore -- backups/app-<timestamp>.sqlite --yes
# Docker: docker compose stop app
#         docker compose run --rm app node scripts/restore.mjs /backups/app-<timestamp>.sqlite --yes
#         docker compose start app
```
Test it every quarter: make a test submission, back up, restore on a spare machine, check the submission is there.
Result of the test in this project: `npm test` > "backup and restore > restores a submission made before the backup": passed.

## 8. Rotating secrets
- **Session secret:** set a new `NUXT_APP_SECRET`, restart. Everyone is signed out once.
- **AI key:** create a new key at the provider, put it in `NUXT_LLM_API_KEY`, restart, then revoke the old key.
- **A user's password:** disable the account and create a new one (password change by users is designed, not built).

## 9. Reading the logs
Every line on the console (`docker compose logs -f app`) is one JSON object:
`{"t":"...","level":"info","msg":"request","requestId":"...","method":"POST","path":"/api/supplier/submissions","status":201,"ms":12,"user":3}`.
Every response carries the same id in the `X-Request-Id` header, so a user's error can be found with
`docker compose logs app | grep <id>`. AI calls are logged as `"msg":"ai call"` with model, tokens, time and cost
(also stored in the `ai_calls` table). Passwords, keys, cookies and supplier contact details are never logged.
The audit trail (who did what, old and new value, reason) is under Administration and in the `audit_log` table.

## 10. When something is down
| Symptom | What to do |
|---|---|
| **AI down, slow or key rejected** | Nothing breaks: procurement gets the calculated comparison and the suppliers' own reasons with a notice. Check the key and credit at the provider; check `"msg":"ai call"` lines for the error. |
| **AI budget used up** | Answers fall back until midnight UTC. Raise `NUXT_AI_DAILY_BUDGET_USD` if justified and restart. |
| **Database error** (`/api/health` returns 503) | Check disk space and the `/data` volume. Restore the last backup (section 7). |
| **Import failed** | The message lists the missing files. Check the legacy folders and that the SAP export was made. The previous data stays. |
| **Many 429 errors** | Users share one IP behind a proxy: raise `NUXT_API_RATE_PER_MIN` or forward `X-Forwarded-For`. |
| **Supplier locked out** | Administration > Unlock. |
