// Read-only view of the audit trail (admins and item managers). There is no route that edits it.
export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin', 'item_manager')
  const q = getQuery(event)
  const limit = Math.min(Number(q.limit) || 200, 1000)
  return useDb().prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit)
})
