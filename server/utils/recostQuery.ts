import { z } from 'zod'

export const recostSchema = z.object({
  product: z.string().regex(/^\d{6}$/, 'Choose a product'),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date').optional(),
  includePending: z.coerce.boolean().optional().default(false),
})
