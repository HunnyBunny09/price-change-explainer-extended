// PR-5: a submission made before the backup is back after the restore.
import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { openDb, migrate } from '../server/lib/db.mjs'
import { runImport } from '../server/lib/importer.mjs'
import { createSubmission } from '../server/lib/submissions.mjs'

describe('backup and restore', () => {
  it('restores a submission made before the backup', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pce-bk-'))
    const dbFile = join(dir, 'app.sqlite')
    const env = { ...process.env, NUXT_DB_PATH: dbFile }
    let db = openDb(dbFile)
    migrate(db, resolve('server/db/migrations'))
    await runImport(db, resolve('sample_data/exports'), resolve('sample_data/company_files'))
    const u = db.prepare("INSERT INTO users (email,name,password_hash,role,vendor_id,created_at) VALUES ('s@t','s','x','supplier','100003','2026')").run()
    const s = createSubmission(db, { id: Number(u.lastInsertRowid), email: 's@t', role: 'supplier', vendorId: '100003' },
      { material: '100018', price: '12.95', currency: 'MYR', per: 1, effectiveDate: '2027-01-01', reason: 'Nickel surcharge from the mill' })
    db.close()
    execFileSync('node', ['scripts/backup.mjs', join(dir, 'bk')], { env })
    const backup = join(dir, 'bk', readdirSync(join(dir, 'bk'))[0])
    db = openDb(dbFile); db.exec('DELETE FROM submissions'); expect(db.prepare('SELECT COUNT(*) n FROM submissions').get().n).toBe(0); db.close()
    execFileSync('node', ['scripts/restore.mjs', backup, '--yes'], { env })
    db = openDb(dbFile)
    expect(db.prepare('SELECT reason FROM submissions WHERE id = ?').get(s.id).reason).toBe('Nickel surcharge from the mill')
    db.close()
  })
})
