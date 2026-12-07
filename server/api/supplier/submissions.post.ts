import { submissionSchema, type SubmissionInput } from '#shared/schemas'
import { createSubmission } from '../../lib/submissions.mjs'

export default defineEventHandler(async (event) => {
  const u = await requireRole(event, 'supplier')
  if (!hit(`submit:${u.id}`, 30, 3_600_000))
    throw createError({ statusCode: 429, statusMessage: 'Too many submissions in one hour. Please try later.' })
  const input = await readValid<SubmissionInput>(event, submissionSchema)
  const cfg = useRuntimeConfig()
  const row = asHttp(() => createSubmission(useDb(), u, input,
    { largeChangePct: Number(cfg.largeChangePct), requestId: event.context.requestId }))
  setResponseStatus(event, 201)
  return row
})
