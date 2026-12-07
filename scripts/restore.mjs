// npm run restore -- <backup-file> --yes : replace the database with a backup. STOP THE SERVER FIRST.
import { copyFileSync, existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { dbPath } from './env.mjs'
import { openDb } from '../server/lib/db.mjs'

const [file, yes] = process.argv.slice(2)
if (!file || yes !== '--yes' || !existsSync(file)) {
  console.error('usage: npm run restore -- <backup-file> --yes   (stop the server first)'); process.exit(1)
}
const target = dbPath()
const check = openDb(resolve(file)) // the backup must open and contain our schema
const n = check.prepare('SELECT COUNT(*) s FROM submissions').get().s
check.close()
for (const ext of ['-wal', '-shm']) rmSync(target + ext, { force: true })
copyFileSync(resolve(file), target)
console.log(JSON.stringify({ msg: 'database restored', from: resolve(file), to: target, submissions: n }))
