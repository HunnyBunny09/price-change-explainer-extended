export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  return useDb().prepare('SELECT id, name, country, currency, in_sap FROM vendors ORDER BY name').all()
})
