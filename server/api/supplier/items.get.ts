import { itemsOfVendor, priceInForce } from '../../lib/submissions.mjs'
import { todayMY } from '#shared/schemas'

// The signed-in supplier's own items with the price in force today. vendorId comes from the session only.
export default defineEventHandler(async (event) => {
  const u = await requireRole(event, 'supplier')
  const db = useDb(); const today = todayMY()
  return itemsOfVendor(db, u.vendorId!, today).map((i: any) => ({ ...i, current: priceInForce(db, u.vendorId!, i.material, today) }))
})
