import { decisionSchema } from '#shared/schemas'
import { decide } from '../../../../lib/submissions.mjs'

export default defineEventHandler(async (event) => {
  const u = await requireRole(event, 'item_manager')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id < 1) throw createError({ statusCode: 400, statusMessage: 'Invalid submission number' })
  const b = await readValid<{ decision: 'approved' | 'rejected', reason: string }>(event, decisionSchema)
  return asHttp(() => decide(useDb(), u, id, b.decision, b.reason, { requestId: event.context.requestId }))
})
