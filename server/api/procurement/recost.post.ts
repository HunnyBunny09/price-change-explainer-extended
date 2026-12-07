import { recost, reproduceSap } from '../../lib/costing.mjs'

// Re-cost a product with the approved (and optionally pending) submissions, compared with SAP today
// and last year's BOM. Pure calculation, no AI: always fast (PR-15).
export default defineEventHandler(async (event) => {
  await requireRole(event, 'procurement', 'item_manager')
  const b = await readValid<{ product: string, asOf?: string, includePending: boolean }>(event, recostSchema)
  const db = useDb()
  try {
    const rc = recost(db, b.product, { asOf: b.asOf, includePending: b.includePending })
    return { ...rc, reproduction: reproduceSap(db, b.product) }
  }
  catch (e: any) { throw createError({ statusCode: 404, statusMessage: e.message }) }
})
