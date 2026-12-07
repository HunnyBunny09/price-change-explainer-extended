# Cost estimate

| | |
|---|---|
| Model | `gpt-6-luna` (OpenAI), prompt `procurement_v1` |
| Run date | 7 December 2026 |
| Calls in the run log | `logs/run_log.jsonl` (evaluation calls, with input and output); app calls are in the `ai_calls` table, exported with `npm run export-ai-log` to `logs/ai_calls.jsonl` (no prompts, no personal data) |
| Price (standard tier) | **USD 0.10 per 1M input tokens, USD 0.50 per 1M output tokens** |
| Pricing source | OpenAI API pricing, https://developers.openai.com/api/docs/pricing, read 7 December 2026 (the page also lists a cheaper USD 0.05 / 0.25 row of unclear tier; we use the higher standard rate) |

## Tokens per question
The evidence is small because only **changed items and their submissions** are sent (no price history, no file paths,
no account details). Product 200011 with 18 changed items and 8 submissions (evaluation run):

| | gpt-6-luna |
|---|---|
| Input tokens | 4,360 (prompt about 600 + evidence) |
| Output tokens | 1,567 (including the model's reasoning) |
| Time | 7.8 s |

## Cost of one question
4,360 x 0.10 / 1,000,000 + 1,567 x 0.50 / 1,000,000 = 0.000436 + 0.000784 = **USD 0.0012 (about RM 0.005)**.
Checked against the run log: the program recorded USD 0.00122 for this call (same prices, actual token counts): 0 %
difference. A product where many items have submissions sends more evidence; assume up to USD 0.003.

## Per month
Assumption: 12 products; most questions come after the annual price round (January) and after approvals.
About **100 questions in a normal month, 300 in a peak month**.

| Volume | Cost (USD 0.0012 to 0.003 per question) |
|---|---|
| 100 questions | USD 0.12 to 0.30 |
| 300 questions (peak) | USD 0.36 to 0.90 |
| **Hard cap** | `NUXT_AI_DAILY_BUDGET_USD` = USD 1 a day, so at most about USD 30 a month whatever happens |

Each user is also limited to 20 AI answers an hour (`NUXT_AI_PER_USER_PER_HOUR`). The comparison and the suppliers'
reasons are always shown without AI, so the cap never blocks the work.

## Failure and load
- AI slow (30 s timeout, one retry), down, key rejected, user limit or budget reached: the page shows the calculated
  comparison and every submitted reason with a notice (`fallbackAnswer` in `server/lib/ai.mjs`, tested).
- 20 users at once: pages p95 83 ms, 0 errors ([docs/capacity.md](../docs/capacity.md)). The AI answer runs once per
  question per user and does not slow the pages.
