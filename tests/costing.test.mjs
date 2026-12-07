import { describe, it, expect, beforeAll } from 'vitest'
import { freshDb, addUser } from './helpers.mjs'
import { recost, reproduceSap } from '../server/lib/costing.mjs'
import { createSubmission, decide } from '../server/lib/submissions.mjs'

let db
beforeAll(async () => { db = await freshDb() })

describe('re-costing', () => {
  it('reproduces SAP\'s costed BOM exactly for every product before any submission', () => {
    const products = db.prepare('SELECT product FROM costed_totals').all().map(r => r.product)
    expect(products.length).toBeGreaterThan(0)
    for (const p of products) expect(reproduceSap(db, p)).toMatchObject({ ok: true })
  })

  it('item contributions add up to the change against SAP and against last year', () => {
    const r = recost(db, '200001')
    const sum = k => r.items.reduce((s, i) => s + Number(i[k]), 0)
    expect(sum('vsSap')).toBeCloseTo(Number(r.changeVsSap), 4)
    expect(sum('vsOld')).toBeCloseTo(Number(r.changeVsOld), 3)
  })

  it('uses an approved price from its effective date, not a pending one', () => {
    const sup = addUser(db, 'cost-sup@test', 'supplier', '100003')
    const mgr = addUser(db, 'cost-mgr@test', 'item_manager')
    const before = recost(db, '200001', { asOf: '2027-01-01' }).totalNew
    const s = createSubmission(db, sup, { material: '100018', price: '15.00', currency: 'MYR', per: 1,
      effectiveDate: '2027-01-01', reason: 'Nickel surcharge from the steel mill' })
    expect(recost(db, '200001', { asOf: '2027-01-01' }).totalNew).toBe(before) // pending: no effect
    expect(Number(recost(db, '200001', { asOf: '2027-01-01', includePending: true }).totalNew)).toBeGreaterThan(Number(before))
    decide(db, mgr, s.id, 'approved', 'Checked against nickel index')
    expect(recost(db, '200001', { asOf: '2026-12-31' }).totalNew).toBe(before) // not yet effective
    const after = recost(db, '200001', { asOf: '2027-01-01' })
    expect(Number(after.totalNew)).toBeGreaterThan(Number(before))
    const item = after.items.find(i => i.component === '100018')
    expect(item.suppliers.find(x => x.vendorId === '100003').submission.id).toBe(s.id)
  })
})
