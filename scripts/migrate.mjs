// npm run migrate : create or upgrade the database schema
import { env, dbPath } from './env.mjs'
import { openDb, migrate } from '../server/lib/db.mjs'

void env
const db = openDb(dbPath())
const applied = migrate(db)
console.log(JSON.stringify({ msg: 'migrations', db: dbPath(), applied }))
