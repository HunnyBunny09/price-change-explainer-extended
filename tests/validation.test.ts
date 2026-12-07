import { describe, it, expect } from 'vitest'
import { submissionSchema, newUserSchema, todayMY } from '../shared/schemas'

const ok = { material: '100018', price: '12.95', currency: 'MYR', per: 1, effectiveDate: '2099-01-01',
  reason: 'Nickel surcharge from our steel mill' }

describe('price validation', () => {
  it('accepts a correct submission', () => { expect(submissionSchema.safeParse(ok).success).toBe(true) })
  it.each([
    ['price as text', { price: 'abc' }], ['negative price', { price: '-1' }], ['zero price', { price: '0' }],
    ['comma decimal', { price: '12,95' }], ['unknown currency', { currency: 'GBP' }], ['per 10', { per: 10 }],
    ['date in the past', { effectiveDate: '2020-01-01' }], ['no reason', { reason: '' }],
    ['vague reason', { reason: 'price up' }], ['see email', { reason: 'see email' }],
    ['bad item code', { material: '18' }],
  ])('rejects %s', (_n, change) => { expect(submissionSchema.safeParse({ ...ok, ...change }).success).toBe(false) })
  it('uses the Malaysian calendar date', () => {
    expect(todayMY(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01') // 01:00 in Kuala Lumpur
  })
})

describe('account validation', () => {
  it('requires a supplier for supplier accounts only, and strong passwords', () => {
    const base = { email: 'a@b.test', name: 'Aina', password: 'abcdef123456' }
    expect(newUserSchema.safeParse({ ...base, role: 'supplier', vendorId: '100003' }).success).toBe(true)
    expect(newUserSchema.safeParse({ ...base, role: 'supplier', vendorId: '' }).success).toBe(false)
    expect(newUserSchema.safeParse({ ...base, role: 'admin', vendorId: '100003' }).success).toBe(false)
    expect(newUserSchema.safeParse({ ...base, role: 'admin', password: 'short1' }).success).toBe(false)
  })
})
