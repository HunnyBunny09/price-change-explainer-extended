// PR-2: state of the app and its database. No sign-in needed; reveals no data.
export default defineEventHandler((event) => {
  let db = 'ok'; let lastImport: string | null = null; let migrations = 0
  try {
    const d = useDb()
    d.prepare('SELECT 1').get()
    migrations = d.prepare('SELECT COUNT(*) n FROM schema_migrations').get().n
    lastImport = d.prepare('SELECT MAX(finished_at) t FROM import_runs WHERE ok = 1').get()?.t ?? null
  }
  catch (e: any) {
    db = 'error'
    log('error', 'health check: database error', { requestId: event.context.requestId, error: e.message })
  }
  const ok = db === 'ok'
  setResponseStatus(event, ok ? 200 : 503)
  return { status: ok ? 'ok' : 'degraded', app: 'ok', database: db, migrations, lastLegacyImport: lastImport,
    version: '1.0.0', time: new Date().toISOString() }
})
