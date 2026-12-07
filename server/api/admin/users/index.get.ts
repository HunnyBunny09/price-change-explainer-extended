export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  return useDb().prepare(`SELECT u.id, u.email, u.name, u.role, u.vendor_id, v.name vendor_name, u.active,
    u.locked_until, u.created_at FROM users u LEFT JOIN vendors v ON v.id = u.vendor_id ORDER BY u.role, u.email`).all()
})
