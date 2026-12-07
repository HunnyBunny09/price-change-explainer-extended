export default defineEventHandler(async (event) => {
  await requireRole(event, 'procurement', 'item_manager')
  return useDb().prepare(`SELECT c.product id, c.description name, c.total sap_total, o.total old_total
    FROM costed_totals c LEFT JOIN old_bom_totals o ON o.product = c.product ORDER BY c.product`).all()
})
