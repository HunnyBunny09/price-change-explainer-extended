export default defineEventHandler(async (event) => {
  const u = await requireRole(event)
  const vendor = u.vendorId ? useDb().prepare('SELECT id, name FROM vendors WHERE id = ?').get(u.vendorId) : null
  return { user: u, vendor }
})
