// PR-15 measurement: 20 users at once for 30 s against a running server (default http://127.0.0.1:3000).
// Each virtual user signs in once, then repeats the page calls (not the AI answer). Prints p50/p95/max.
// Usage: node scripts/loadtest.mjs [baseUrl] [users] [seconds]
const [base = 'http://127.0.0.1:3000', users = 20, secs = 30] = process.argv.slice(2)
const ACC = [['procurement@demo.test', 'Demo-Procure-2026', 'pro'], ['itemmanager@demo.test', 'Demo-ItemMgr-2026', 'mgr'],
  ['bintang@demo.test', 'Demo-Bintang-2026', 'sup'], ['dongguan@demo.test', 'Demo-Dongguan-2026', 'sup']]
const times = []; let errors = 0
async function timed(path, opts) {
  const t = performance.now(); const r = await fetch(base + path, opts); await r.arrayBuffer()
  times.push(performance.now() - t); if (r.status >= 400) errors++
}
async function vu(i) {
  const [email, password, kind] = ACC[i % ACC.length]
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
  const cookie = r.headers.get('set-cookie').split(';')[0]
  const h = { cookie, 'Content-Type': 'application/json' }
  const end = Date.now() + secs * 1000
  while (Date.now() < end) {
    await timed('/login', {})
    if (kind === 'pro') await timed('/api/procurement/recost', { method: 'POST', headers: h, body: JSON.stringify({ product: '200001', asOf: '2027-01-01' }) })
    if (kind === 'mgr') await timed('/api/manager/queue', { headers: h })
    if (kind === 'sup') { await timed('/api/supplier/items', { headers: h }); await timed('/api/supplier/submissions', { headers: h }) }
    await timed('/api/health', {})
  }
}
await Promise.all(Array.from({ length: Number(users) }, (_, i) => vu(i)))
times.sort((a, b) => a - b)
const p = q => times[Math.min(times.length - 1, Math.floor(q * times.length))].toFixed(0)
console.log(JSON.stringify({ users: Number(users), seconds: Number(secs), requests: times.length, errors,
  perSecond: +(times.length / secs).toFixed(1), p50ms: +p(0.5), p95ms: +p(0.95), maxMs: +times.at(-1).toFixed(0) }))
