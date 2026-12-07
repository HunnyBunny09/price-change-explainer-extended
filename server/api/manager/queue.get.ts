// Item manager: pending submissions. Large changes first, then oldest first.
export default defineEventHandler(async (event) => {
  await requireRole(event, 'item_manager')
  const db = useDb()
  const rows = db.prepare(`SELECT s.*, v.name vendor_name, v.in_sap vendor_in_sap, m.description, m.uom,
      u.email submitted_by_email
    FROM submissions s JOIN vendors v ON v.id = s.vendor_id JOIN materials m ON m.id = s.material
    JOIN users u ON u.id = s.submitted_by
    WHERE s.status = 'pending' ORDER BY s.large_change DESC, s.submitted_at ASC`).all()
  const hist = db.prepare(`SELECT id, price, currency, per, effective_date, status, reason, decision_reason, submitted_at
    FROM submissions WHERE vendor_id = ? AND material = ? AND id <> ? ORDER BY id DESC LIMIT 5`)
  return rows.map((r: any) => ({ ...r, history: hist.all(r.vendor_id, r.material, r.id),
    warnings: [!r.vendor_in_sap && 'This supplier is no longer in the SAP export'].filter(Boolean) }))
})
