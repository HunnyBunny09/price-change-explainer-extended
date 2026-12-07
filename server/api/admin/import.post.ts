import { runImport } from '../../lib/importer.mjs'

// PR-9: re-run the read-only import of the legacy files.
export default defineEventHandler(async (event) => {
  const admin = await requireRole(event, 'admin')
  const cfg = useRuntimeConfig()
  try {
    const res = await runImport(useDb(), cfg.legacyExportsDir, cfg.legacyCompanyDir, admin.email)
    audit(event, 'legacy_import', { userId: admin.id, email: admin.email, entity: 'import_runs', entityId: res.runId, newValue: res.counts })
    const flags = useDb().prepare('SELECT kind, detail FROM import_flags WHERE run_id = ?').all(res.runId)
    return { ...res, flags }
  }
  catch (e: any) {
    log('error', 'legacy import failed', { requestId: event.context.requestId, error: e.message })
    throw createError({ statusCode: 400, statusMessage: 'Import failed: ' + e.message.replace(/\/[^ ]*\//g, '…/') })
  }
})
