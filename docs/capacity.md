# Capacity measurement (PR-15)

`node scripts/loadtest.mjs http://127.0.0.1:3000 20 30` against the production build (`npm start`), 7 Dec 2026,
on one machine (Node 24, SQLite on local disk). 20 virtual users at once (procurement, item manager and two
suppliers), each signs in and then repeats its page calls without pause for 30 seconds: the sign-in page,
`/api/procurement/recost` (full re-costing of a 15-item product), `/api/manager/queue`, `/api/supplier/items`,
`/api/supplier/submissions`, `/api/health`. The AI answer is excluded (it is measured separately).

| Users | Duration | Requests | Errors | Requests/s | p50 | **p95** | max |
|---|---|---|---|---|---|---|---|
| 20 | 30 s | 14,624 | 0 | 487 | 36 ms | **83 ms** | 289 ms |

Target: pages under 1 second at the 95th percentile: **met (83 ms)**. The per-IP rate limits were raised for this
test only (`NUXT_API_RATE_PER_MIN=100000 NUXT_LOGIN_RATE_PER_MIN=1000`), because all 20 users came from one IP.

**AI answer:** shows a progress counter; 30-second timeout with one retry, then the fallback answer (the comparison
and the suppliers' reasons). Measured on the procurement page: see `submission/cost_estimate.md`.
