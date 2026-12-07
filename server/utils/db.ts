// One database connection per server process. Migrations run at start-up; the first administrator
// is created from NUXT_ADMIN_EMAIL / NUXT_ADMIN_INITIAL_PASSWORD only if no administrator exists.
import bcrypt from 'bcryptjs'
import { openDb, migrate } from '../lib/db.mjs'

let _db: any = null

export function useDb() {
  if (_db) return _db
  const cfg = useRuntimeConfig()
  _db = openDb(cfg.dbPath)
  const applied = migrate(_db)
  log('info', 'database ready', { applied })
  bootstrapAdmin(_db, cfg.adminEmail, cfg.adminInitialPassword)
  return _db
}

export function closeDb() {
  if (_db) { _db.close(); _db = null }
}

// The example values from .env.example must never become real secrets (PR-6: no default password).
export function isPlaceholder(v: string | undefined): boolean {
  return !v || /^(choose-a-strong-password|replace-with|your-|changeme|password)/i.test(v)
}

function bootstrapAdmin(db: any, email: string, password: string) {
  const has = db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'admin'").get().n
  if (has) return
  if (isPlaceholder(password) && password) {
    log('error', 'NUXT_ADMIN_INITIAL_PASSWORD is still the example value from .env.example: set your own password. No administrator created.')
    return
  }
  if (!email || !password || password.length < 12) {
    log('warn', 'no administrator yet: set NUXT_ADMIN_EMAIL and NUXT_ADMIN_INITIAL_PASSWORD (12+ characters) and restart')
    return
  }
  const now = new Date().toISOString()
  const r = db.prepare('INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(email, 'Administrator', bcrypt.hashSync(password, 12), 'admin', now)
  db.prepare('INSERT INTO audit_log (at, user_email, action, entity, entity_id, new_value) VALUES (?, ?, ?, ?, ?, ?)')
    .run(now, 'system', 'account_created', 'users', String(r.lastInsertRowid), JSON.stringify({ email, role: 'admin' }))
  log('info', 'first administrator created', { email })
}
