// Validation rules shared by the page (instant feedback) and the server (the real check, PR-10).
import { z } from 'zod'

export const CURRENCIES = ['MYR', 'USD', 'EUR', 'CNY'] as const
export const PER = [1, 100, 1000] as const
export const ROLES = ['supplier', 'item_manager', 'procurement', 'admin'] as const

/** Today's date in Malaysia (effective dates are Malaysian calendar dates). */
export function todayMY(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(d)
}

export const submissionSchema = z.object({
  material: z.string().trim().regex(/^\d{6}$/, 'Choose an item from the list'),
  price: z.string().trim()
    .regex(/^\d{1,9}(\.\d{1,6})?$/, 'Enter a price like 12.50 (dot for decimals, up to 6 decimals)')
    .refine(v => Number(v) > 0, 'The price must be more than zero'),
  currency: z.enum(CURRENCIES, { message: 'Choose MYR, USD, EUR or CNY' }),
  per: z.coerce.number().refine(v => (PER as readonly number[]).includes(v), 'Price per 1, 100 or 1000 units'),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date')
    .refine(v => v >= todayMY(), 'The effective date cannot be in the past'),
  reason: z.string().trim()
    .min(10, 'Please explain the reason in at least 10 characters')
    .max(500, 'Keep the reason under 500 characters')
    .refine(v => !/^(-|n\/?a|tbc|see email|price up|increase)\.?$/i.test(v), 'Please give the actual reason, not just "price up" or "see email"'),
})
export type SubmissionInput = z.infer<typeof submissionSchema>

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter your email address').max(200),
  password: z.string().min(1, 'Enter your password').max(200),
})

export const newUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(200),
  name: z.string().trim().min(2, 'Enter a name').max(100),
  role: z.enum(ROLES),
  vendorId: z.string().trim().regex(/^\d{1,10}$/).optional().or(z.literal('')),
  password: z.string().min(12, 'Passwords need at least 12 characters').max(200)
    .refine(v => /[A-Za-z]/.test(v) && /\d/.test(v), 'Use letters and numbers'),
}).refine(u => (u.role === 'supplier') === !!u.vendorId, { message: 'A supplier account needs a supplier; other roles must not have one', path: ['vendorId'] })

export const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().trim().min(5, 'Give a reason for the decision (at least 5 characters)').max(500),
})
