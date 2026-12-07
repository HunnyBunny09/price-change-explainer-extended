import { z } from 'zod'
import { approvedForSap, toCsv } from '../../lib/sapExport.mjs'

const schema = z.object({ onlyNew: z.boolean().default(true) })

// PR-9: approved prices as a file the item manager uses to update SAP. Marks them as exported.
export default defineEventHandler(async (event) => {
  const u = await requireRole(event, 'item_manager')
  const { onlyNew } = await readValid<{ onlyNew: boolean }>(event, schema)
  const db = useDb()
  const rows = approvedForSap(db, { onlyNew })
  const now = new Date().toISOString()
  const mark = db.prepare('UPDATE submissions SET exported_at = ? WHERE id = ? AND exported_at IS NULL')
  for (const r of rows) mark.run(now, r.id)
  audit(event, 'export_for_sap', { userId: u.id, email: u.email, entity: 'submissions',
    entityId: rows.map((r: any) => r.id).join(',') || 'none', newValue: { count: rows.length, onlyNew } })
  setResponseHeaders(event, { 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="SAP_PRICE_UPDATE_${now.slice(0, 10)}.csv"` })
  return toCsv(rows)
})
