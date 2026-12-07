// End-to-end test of the main journey (PR-13), against the real production build:
// supplier signs in and submits -> item manager approves -> procurement sees the re-costed product
// citing the submission -> the audit trail has every step. Uses a temporary database and sample_data.
// Run after "npm run build":  npm run test:e2e
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const port = 3100 + Math.floor(Math.random() * 500)
const base = `http://127.0.0.1:${port}`
const env = { ...process.env, PORT: String(port), NUXT_DB_PATH: join(mkdtempSync(join(tmpdir(), 'pce-e2e-')), 'app.sqlite'),
  NUXT_LEGACY_EXPORTS_DIR: 'sample_data/exports', NUXT_LEGACY_COMPANY_DIR: 'sample_data/company_files',
  NUXT_APP_SECRET: 'e2e-only-secret-0123456789abcdefghijklmnop', NUXT_ADMIN_EMAIL: 'admin@e2e.test',
  NUXT_ADMIN_INITIAL_PASSWORD: 'E2e-Admin-Password-1', NUXT_LLM_API_KEY: '' }

const server = spawn('node', ['.output/server/index.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
let out = ''; server.stdout.on('data', d => (out += d)); server.stderr.on('data', d => (out += d))
const stop = () => server.kill('SIGTERM')

async function call(path, { method = 'GET', body, cookie } = {}) {
  const r = await fetch(base + path, { method, body: body && JSON.stringify(body), redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) } })
  const text = await r.text()
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], json: (() => { try { return JSON.parse(text) } catch { return text } })() }
}
async function login(email, password) {
  const r = await call('/api/auth/login', { method: 'POST', body: { email, password } })
  assert.equal(r.status, 200, `login ${email}: ${JSON.stringify(r.json)}`)
  return r.cookie
}

try {
  // wait for the server and for the start-up import of the legacy files (up to 30 s)
  for (let i = 0; i < 150; i++) {
    try { const r = await call('/api/health'); if (r.status === 200 && r.json.lastLegacyImport) break } catch { /* starting */ }
    await new Promise(r => setTimeout(r, 200))
  }
  const h = await call('/api/health'); assert.equal(h.json.database, 'ok'); assert.ok(h.json.lastLegacyImport, 'imported at start-up')
  execFileSync('node', ['scripts/seed-demo.mjs'], { env })
  const sup = await login('bintang@demo.test', 'Demo-Bintang-2026')
  const s = await call('/api/supplier/submissions', { method: 'POST', cookie: sup, body: { material: '100018', price: '12.95',
    currency: 'MYR', per: 1, effectiveDate: '2027-01-01', reason: 'Nickel surcharge from our steel mill since October' } })
  assert.equal(s.status, 201, JSON.stringify(s.json))
  assert.equal((await call('/api/manager/queue', { cookie: sup })).status, 403, 'supplier must not see the queue')
  const mgr = await login('itemmanager@demo.test', 'Demo-ItemMgr-2026')
  const q = await call('/api/manager/queue', { cookie: mgr }); assert.ok(q.json.some(x => x.id === s.json.id))
  const d = await call(`/api/manager/submissions/${s.json.id}/decision`, { method: 'POST', cookie: mgr, body: { decision: 'approved', reason: 'Checked the nickel index' } })
  assert.equal(d.json.status, 'approved')
  const pro = await login('procurement@demo.test', 'Demo-Procure-2026')
  const rc = await call('/api/procurement/recost', { method: 'POST', cookie: pro, body: { product: '200001', asOf: '2027-01-01' } })
  assert.ok(rc.json.reproduction.ok, 'reproduces SAP')
  const it = rc.json.items.find(i => i.component === '100018')
  assert.equal(it.suppliers.find(x => x.submission)?.submission.id, s.json.id)
  assert.equal(it.vsSap, '0.3575')
  const ex = await call('/api/procurement/explain', { method: 'POST', cookie: pro, body: { product: '200001', asOf: '2027-01-01' } })
  assert.equal(ex.status, 200); assert.ok(['ai', 'fallback'].includes(ex.json.meta.mode))
  assert.ok(ex.json.answer.items.find(i => i.component === '100018').quotes.some(q => q.ref === `S${s.json.id}`))
  const adm = await login('admin@e2e.test', 'E2e-Admin-Password-1')
  const audit = await call('/api/admin/audit', { cookie: adm })
  for (const a of ['submit', 'approve', 'price_change', 'login']) assert.ok(audit.json.some(r => r.action === a), `audit has ${a}`)
  console.log('E2E PASSED: submit -> approve -> re-cost with S' + s.json.id + ' -> explanation -> audit trail')
  stop(); process.exit(0)
}
catch (e) {
  console.error('E2E FAILED:', e.message); console.error(out.split('\n').slice(-15).join('\n')); stop(); process.exit(1)
}
