import { recost } from '../../lib/costing.mjs'
import { explain, fallbackAnswer, buildEvidence, PROMPT_VERSION } from '../../lib/ai.mjs'

// PR-12: AI on the server only, with a per-user hourly limit, a daily cost cap, a fallback,
// a versioned prompt, checked output and a log of every call. The key never leaves the server.
export default defineEventHandler(async (event) => {
  const u = await requireRole(event, 'procurement', 'item_manager')
  const b = await readValid<{ product: string, asOf?: string, includePending: boolean }>(event, recostSchema)
  const cfg = useRuntimeConfig()
  const db = useDb()
  let rc
  try { rc = recost(db, b.product, { asOf: b.asOf, includePending: b.includePending }) }
  catch (e: any) { throw createError({ statusCode: 404, statusMessage: e.message }) }

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const usedHour = db.prepare("SELECT COUNT(*) n FROM ai_calls WHERE user_id = ? AND at > ? AND mode = 'ai'").get(u.id, hourAgo).n
  const today = new Date().toISOString().slice(0, 10)
  const spent = Number(db.prepare("SELECT COALESCE(SUM(CAST(cost_usd AS REAL)), 0) s FROM ai_calls WHERE substr(at, 1, 10) = ?").get(today).s)
  let res: any
  if (usedHour >= Number(cfg.aiPerUserPerHour)) {
    const [ev, index] = buildEvidence(rc)
    res = { mode: 'limited', answer: fallbackAnswer(ev, `you have used your ${cfg.aiPerUserPerHour} AI answers for this hour`), problems: [], evidence: ev, index, tokensIn: 0, tokensOut: 0, latencyMs: 0, costUsd: 0, model: cfg.llmModel }
  }
  else if (spent >= Number(cfg.aiDailyBudgetUsd)) {
    const [ev, index] = buildEvidence(rc)
    res = { mode: 'budget', answer: fallbackAnswer(ev, 'the daily AI budget is used up'), problems: [], evidence: ev, index, tokensIn: 0, tokensOut: 0, latencyMs: 0, costUsd: 0, model: cfg.llmModel }
    log('warn', 'AI daily budget reached', { requestId: event.context.requestId, spentUsd: spent })
  }
  else {
    res = await explain(rc, { apiKey: cfg.llmApiKey, model: cfg.llmModel, timeoutMs: Number(cfg.llmTimeoutMs) })
  }
  db.prepare(`INSERT INTO ai_calls (at, user_id, product, model, prompt_version, mode, tokens_in, tokens_out, latency_ms, cost_usd, problems_json, request_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(new Date().toISOString(), u.id, b.product, res.model, PROMPT_VERSION, res.mode,
    res.tokensIn, res.tokensOut, res.latencyMs, String(res.costUsd), JSON.stringify(res.problems), event.context.requestId)
  log('info', 'ai call', { requestId: event.context.requestId, product: b.product, mode: res.mode, model: res.model,
    tokensIn: res.tokensIn, tokensOut: res.tokensOut, ms: res.latencyMs, costUsd: res.costUsd, checks: res.problems.length })
  // only what the page needs about each cited submission (no account emails: data minimisation, PR-17)
  const evidence = Object.fromEntries(Object.entries(res.index || {}).map(([k, v]: [string, any]) => [k,
    { component: v.component, supplier: v.supplier, id: v.id, status: v.status, effectiveDate: v.effectiveDate,
      reason: v.reason, submittedAt: v.submittedAt, decidedAt: v.decidedAt, suspicious: v.suspicious }]))
  return { recost: rc, answer: res.answer, checks: res.problems, evidence,
    meta: { mode: res.mode, model: res.model, prompt: PROMPT_VERSION, tokensIn: res.tokensIn, tokensOut: res.tokensOut,
      latencyMs: res.latencyMs, costUsd: res.costUsd } }
})
