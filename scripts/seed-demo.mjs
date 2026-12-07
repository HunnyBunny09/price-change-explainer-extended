// npm run seed:demo : DEMONSTRATION accounts only (fake names, stated demo passwords).
// Never run this on a real installation; a normal installation has no default accounts (PR-6).
import bcrypt from 'bcryptjs'
import { dbPath } from './env.mjs'
import { openDb, migrate } from '../server/lib/db.mjs'

export const DEMO = [
  { email: 'bintang@demo.test', name: 'Aina (Bintang Supplies, demo)', role: 'supplier', vendorId: '100003', password: 'Demo-Bintang-2026' },
  { email: 'dongguan@demo.test', name: 'Li Wei (Dongguan Hengtai, demo)', role: 'supplier', vendorId: '100011', password: 'Demo-Dongguan-2026' },
  { email: 'stuttgart@demo.test', name: 'Jonas (Stuttgart Technik, demo)', role: 'supplier', vendorId: '100015', password: 'Demo-Stuttgart-2026' },
  { email: 'itemmanager@demo.test', name: 'Farah (item manager, demo)', role: 'item_manager', vendorId: null, password: 'Demo-ItemMgr-2026' },
  { email: 'procurement@demo.test', name: 'Ravi (procurement, demo)', role: 'procurement', vendorId: null, password: 'Demo-Procure-2026' },
]

const db = openDb(dbPath())
migrate(db)
const now = new Date().toISOString()
for (const u of DEMO) {
  if (u.vendorId && !db.prepare('SELECT 1 FROM vendors WHERE id = ?').get(u.vendorId)) {
    console.error(`Vendor ${u.vendorId} not found: run "npm run import" first`); process.exit(1)
  }
  const r = db.prepare(`INSERT INTO users (email, name, password_hash, role, vendor_id, created_at) VALUES (?,?,?,?,?,?)
    ON CONFLICT(email) DO NOTHING`).run(u.email, u.name, bcrypt.hashSync(u.password, 12), u.role, u.vendorId, now)
  if (r.changes) db.prepare(`INSERT INTO audit_log (at, user_email, action, entity, entity_id, new_value, reason)
    VALUES (?, 'seed:demo', 'account_created', 'users', ?, ?, 'demonstration account')`)
    .run(now, String(r.lastInsertRowid), JSON.stringify({ email: u.email, role: u.role }))
}
console.log('Demonstration accounts (fake, demo only):')
for (const u of DEMO) console.log(`  ${u.role.padEnd(13)} ${u.email.padEnd(24)} ${u.password}`)
