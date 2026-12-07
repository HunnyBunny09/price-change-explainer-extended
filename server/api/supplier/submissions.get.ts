export default defineEventHandler(async (event) => {
  const u = await requireRole(event, 'supplier')
  return useDb().prepare(`SELECT s.id, s.material, m.description, s.price, s.currency, s.per, s.effective_date,
    s.reason, s.previous_price, s.previous_currency, s.change_pct, s.large_change, s.status, s.submitted_at,
    s.decided_at, s.decision_reason
    FROM submissions s JOIN materials m ON m.id = s.material WHERE s.vendor_id = ? ORDER BY s.id DESC LIMIT 500`)
    .all(u.vendorId)
})
