// npm run import : read the legacy system's exported files (read only) into our database.
// Safe to run again; it never touches users, submissions or the audit trail.
import { dbPath, legacyDirs } from './env.mjs'
import { openDb, migrate } from '../server/lib/db.mjs'
import { runImport } from '../server/lib/importer.mjs'
import { reproduceSap } from '../server/lib/costing.mjs'

const db = openDb(dbPath())
migrate(db)
const [e, c] = legacyDirs()
const res = await runImport(db, e, c, 'cli')
const products = db.prepare('SELECT product FROM costed_totals ORDER BY product').all().map(r => r.product)
const checks = products.map(p => reproduceSap(db, p))
const flags = db.prepare('SELECT kind, COUNT(*) n FROM import_flags WHERE run_id = ? GROUP BY kind').all(res.runId)
db.prepare(`INSERT INTO audit_log (at, user_email, action, entity, entity_id, new_value, reason)
  VALUES (?, 'cli', 'legacy_import', 'import_runs', ?, ?, 'npm run import')`)
  .run(new Date().toISOString(), String(res.runId), JSON.stringify(res.counts))
console.log(JSON.stringify({ msg: 'import done', ...res, flags,
  reproducesSap: checks.every(c => c.ok), failures: checks.filter(c => !c.ok) }, null, 1))
