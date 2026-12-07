export default defineEventHandler(async (event) => {
  await requireRole(event, 'item_manager')
  return useDb().prepare(`SELECT s.id, s.vendor_id, v.name vendor_name, s.material, m.description, s.price, s.currency,
      s.per, s.effective_date, s.reason, s.change_pct, s.large_change, s.status, s.decided_at, s.decision_reason,
      d.email decided_by_email, s.exported_at
    FROM submissions s JOIN vendors v ON v.id = s.vendor_id JOIN materials m ON m.id = s.material
    LEFT JOIN users d ON d.id = s.decided_by
    WHERE s.status IN ('approved','rejected') ORDER BY s.decided_at DESC LIMIT 200`).all()
})
