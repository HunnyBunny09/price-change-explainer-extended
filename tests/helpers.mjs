// Test database: in memory, real migrations, real import of sample_data (no network, no AI).
import bcrypt from 'bcryptjs'
import { resolve } from 'node:path'
import { openDb, migrate } from '../server/lib/db.mjs'
import { runImport } from '../server/lib/importer.mjs'

export async function freshDb() {
  const db = openDb(':memory:')
  migrate(db, resolve('server/db/migrations'))
  await runImport(db, resolve('sample_data/exports'), resolve('sample_data/company_files'), 'test')
  return db
}

export function addUser(db, email, role, vendorId = null) {
  const r = db.prepare('INSERT INTO users (email, name, password_hash, role, vendor_id, created_at) VALUES (?,?,?,?,?,?)')
    .run(email, email, bcrypt.hashSync('x', 4), role, vendorId, new Date().toISOString())
  return { id: Number(r.lastInsertRowid), email, name: email, role, vendorId }
}
