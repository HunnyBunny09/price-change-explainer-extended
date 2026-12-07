// npm run export-ai-log : write the app's AI call log (ai_calls table: no prompts, no keys, no personal data)
// to logs/ai_calls.jsonl for the cost estimate and the submission.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dbPath } from './env.mjs'
import { openDb } from '../server/lib/db.mjs'

const rows = openDb(dbPath()).prepare('SELECT at, product, model, prompt_version, mode, tokens_in, tokens_out, latency_ms, cost_usd, problems_json FROM ai_calls ORDER BY id').all()
mkdirSync('logs', { recursive: true })
writeFileSync('logs/ai_calls.jsonl', rows.map(r => JSON.stringify(r)).join('\n') + '\n')
console.log(`logs/ai_calls.jsonl: ${rows.length} AI calls`)
