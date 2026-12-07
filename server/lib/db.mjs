// SQLite through Node's built-in driver (node:sqlite): no native build step, works the same
// on Windows, Linux and in Docker. Migrations are plain SQL files applied in order, once.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export function migrationsDir() {
  return process.env.NUXT_MIGRATIONS_DIR || resolve(process.cwd(), 'server/db/migrations')
}

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  return db
}

export function migrate(db, dir = migrationsDir()) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)')
  const done = new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version))
  const files = readdirSync(dir).filter(f => /^\d+_.*\.sql$/.test(f)).sort()
  const applied = []
  for (const f of files) {
    if (done.has(f)) continue
    tx(db, () => {
      db.exec(readFileSync(join(dir, f), 'utf8'))
      db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run(f, new Date().toISOString())
    })
    applied.push(f)
  }
  return applied
}

export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  }
  catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
