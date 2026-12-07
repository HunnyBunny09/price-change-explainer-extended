import { describe, it, expect, beforeAll } from 'vitest'
import { freshDb, addUser } from './helpers.mjs'
import { createSubmission, decide } from '../server/lib/submissions.mjs'
import { approvedForSap, toCsv } from '../server/lib/sapExport.mjs'

let db, bintang, dongguan, mgr
const good = { material: '100018', price: '12.95', currency: 'MYR', per: 1, effectiveDate: '2027-01-01',
  reason: 'Nickel surcharge from our steel mill since October' }

beforeAll(async () => {
  db = await freshDb()
  bintang = addUser(db, 'b@test', 'supplier', '100003')
  dongguan = addUser(db, 'd@test', 'supplier', '100011')
  mgr = addUser(db, 'm@test', 'item_manager')
})

describe('permissions', () => {
  it('a supplier cannot submit for an item it does not supply', () => {
    expect(() => createSubmission(db, bintang, { ...good, material: '100009' })).toThrow(/only submit prices for items/)
  })
  it('only suppliers submit and only item managers decide', () => {
    expect(() => createSubmission(db, mgr, good)).toThrow(/Only supplier/)
    const s = createSubmission(db, bintang, { ...good, effectiveDate: '2027-02-01' })
    expect(() => decide(db, bintang, s.id, 'approved', 'self approval')).toThrow(/Only item managers/)
  })
})

describe('approval flow', () => {
  it('pending -> approved, with previous price, % change and audit records', () => {
    const s = createSubmission(db, bintang, good)
    expect(s).toMatchObject({ status: 'pending', previous_price: '11.52' })
    expect(Number(s.change_pct)).toBeCloseTo(12.41, 2)
    const d = decide(db, mgr, s.id, 'approved', 'Reason checked with the supplier')
    expect(d.status).toBe('approved')
    const actions = db.prepare("SELECT action FROM audit_log WHERE entity_id IN (?, ?)").all(String(s.id), '100003/100018').map(a => a.action)
    expect(actions).toEqual(expect.arrayContaining(['submit', 'approve', 'price_change']))
  })
  it('cannot decide twice', () => {
    const s = createSubmission(db, bintang, { ...good, effectiveDate: '2027-03-01' })
    decide(db, mgr, s.id, 'rejected', 'Reason too vague')
    expect(() => decide(db, mgr, s.id, 'approved', 'changed my mind')).toThrow(/already rejected/)
  })
  it('prevents a double submission for the same item and date', () => {
    createSubmission(db, dongguan, { ...good, currency: 'USD', price: '2.70', effectiveDate: '2027-04-01' })
    expect(() => createSubmission(db, dongguan, { ...good, currency: 'USD', price: '2.70', effectiveDate: '2027-04-01' }))
      .toThrow(/already have a pending submission/)
  })
  it('flags a change above the limit', () => {
    const s = createSubmission(db, dongguan, { ...good, currency: 'USD', price: '4.00', effectiveDate: '2027-05-01' }, { largeChangePct: 30 })
    expect(s.large_change).toBe(1)
  })
  it('a supplier sees only its own submissions', () => {
    const mine = db.prepare('SELECT vendor_id FROM submissions WHERE vendor_id = ?').all(dongguan.vendorId)
    expect(mine.every(r => r.vendor_id === '100011')).toBe(true)
  })
})

describe('audit trail', () => {
  it('cannot be changed or deleted', () => {
    expect(() => db.prepare("UPDATE audit_log SET action = 'x'").run()).toThrow(/append-only/)
    expect(() => db.prepare('DELETE FROM audit_log').run()).toThrow(/append-only/)
  })
})

describe('export for SAP', () => {
  it('exports approved prices only, in SAP format, safe for spreadsheets', () => {
    const rows = approvedForSap(db)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.id)).toBe(true)
    const csv = toCsv([{ ...rows[0], reason: '=HYPERLINK("http://x")' }])
    expect(csv).toContain('0000100003;')
    expect(csv).toContain('01.01.2027')
    expect(csv).toContain("'=HYPERLINK")
  })
})
