import { runImport } from '../lib/importer.mjs'

// Start-up: open the database (migrations run), import the legacy files once if the database has
// none yet, and close the database cleanly when the server stops.
export default defineNitroPlugin(async (nitro) => {
  // refuse to run with the example session secret from .env.example (anyone could forge a session)
  const secret = process.env.NUXT_APP_SECRET || ''
  if (isPlaceholder(secret) || secret.length < 32) {
    log('error', 'NUXT_APP_SECRET is missing, too short or still the example value: set a random secret of 32+ characters (see .env.example). Stopping.')
    process.exit(1)
  }
  // unexpected errors: full detail in the server log (with the request id), only a plain message to the browser
  nitro.hooks.hook('error', (error: any, ctx: any) => {
    const status = error?.statusCode || 500
    if (status < 500) return
    const id = ctx?.event?.context?.requestId
    log('error', 'unexpected error', { requestId: id, status, error: error?.message, stack: String(error?.stack || '').split('\n').slice(0, 4).join(' | ') })
    error.message = `Something went wrong. Please try again. (reference: ${id || 'none'})`
    error.statusMessage = 'Something went wrong'
    error.stack = ''
    if (error.data) error.data = undefined
    if (error.cause) error.cause = undefined
  })
  const db = useDb()
  const cfg = useRuntimeConfig()
  const empty = !db.prepare('SELECT COUNT(*) n FROM costed_totals').get().n
  if (empty && cfg.legacyExportsDir && cfg.legacyCompanyDir) {
    try {
      const r = await runImport(db, cfg.legacyExportsDir, cfg.legacyCompanyDir, 'startup')
      log('info', 'legacy data imported at start-up', { runId: r.runId, ...r.counts })
    }
    catch (e: any) { log('error', 'start-up import failed; run it from the admin page', { error: e.message }) }
  }
  nitro.hooks.hook('close', () => { closeDb(); log('info', 'database closed, server stopped') })
})
