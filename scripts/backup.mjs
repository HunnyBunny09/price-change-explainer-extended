// npm run backup [folder] : consistent copy of the live database (safe while the server runs: VACUUM INTO).
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { dbPath, env } from './env.mjs'
import { openDb } from '../server/lib/db.mjs'

const dir = resolve(process.argv[2] || env('BACKUP_DIR', 'backups'))
mkdirSync(dir, { recursive: true })
const file = join(dir, `app-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`)
const db = openDb(dbPath())
db.prepare('VACUUM INTO ?').run(file)
const n = db.prepare('SELECT (SELECT COUNT(*) FROM submissions) s, (SELECT COUNT(*) FROM audit_log) a, (SELECT COUNT(*) FROM users) u').get()
db.close()
console.log(JSON.stringify({ msg: 'backup written', file, submissions: n.s, auditRows: n.a, users: n.u }))
