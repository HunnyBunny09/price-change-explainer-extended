// Submission workflow (PR-8), independent of the web layer so it can be tested directly.
// pending -> approved | rejected (with the item manager's reason). An approved price takes effect on
// its effective date (the re-costing picks it up from that date). Nothing is overwritten: every
// submission stays in history, and every step is written to the append-only audit log.
import { D, fix } from './money.mjs'
import { fxOn } from './costing.mjs'

export class WorkflowError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

const nowIso = () => new Date().toISOString()

function auditRow(db, a) {
  db.prepare(`INSERT INTO audit_log (at, user_id, user_email, action, entity, entity_id, old_value, new_value, reason, request_id)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(nowIso(), a.userId ?? null, a.email ?? null, a.action, a.entity ?? null,
    a.entityId == null ? null : String(a.entityId), a.oldValue == null ? null : JSON.stringify(a.oldValue),
    a.newValue == null ? null : JSON.stringify(a.newValue), a.reason ?? null, a.requestId ?? null)
}

/** Items this supplier supplies = items it has a SAP info record for. */
export function itemsOfVendor(db, vendorId, date) {
  return db.prepare(`SELECT DISTINCT p.material, m.description, m.uom FROM sap_prices p JOIN materials m ON m.id = p.material
    WHERE p.vendor_id = ? AND p.valid_to >= ? ORDER BY m.description`).all(vendorId, date)
}

/** The price in force for this supplier and item on a date: latest approved submission, else SAP. */
export function priceInForce(db, vendorId, material, date) {
  const sap = db.prepare(`SELECT price, currency, per, valid_from FROM sap_prices WHERE vendor_id = ? AND material = ?
    AND valid_from <= ? ORDER BY valid_from DESC LIMIT 1`).get(vendorId, material, date)
  const sub = db.prepare(`SELECT id, price, currency, per, effective_date FROM submissions WHERE vendor_id = ? AND material = ?
    AND status = 'approved' AND effective_date <= ? ORDER BY effective_date DESC, id DESC LIMIT 1`).get(vendorId, material, date)
  if (sub && (!sap || sub.effective_date >= sap.valid_from))
    return { price: sub.price, currency: sub.currency, per: Number(sub.per), source: `submission #${sub.id}`, since: sub.effective_date }
  if (sap) return { price: sap.price, currency: sap.currency, per: Number(sap.per), source: 'SAP info record', since: sap.valid_from }
  return null
}

/** % change per unit against the price in force, converting currency if the supplier changed it. */
export function changePct(db, prev, price, currency, per, date) {
  if (!prev) return null
  const a = D(prev.price).div(prev.per).mul(fxOn(db, prev.currency, date))
  const b = D(price).div(per).mul(fxOn(db, currency, date))
  return a.isZero() ? null : b.sub(a).div(a).mul(100)
}

export function createSubmission(db, user, input, { largeChangePct = 30, requestId = null } = {}) {
  if (user.role !== 'supplier' || !user.vendorId) throw new WorkflowError(403, 'Only supplier accounts can submit prices')
  const mine = itemsOfVendor(db, user.vendorId, input.effectiveDate).some(i => i.material === input.material)
  if (!mine) throw new WorkflowError(403, 'You can only submit prices for items your company supplies')
  const prev = priceInForce(db, user.vendorId, input.material, input.effectiveDate)
  const pct = changePct(db, prev, input.price, input.currency, input.per, input.effectiveDate)
  const large = pct !== null && pct.abs().gt(largeChangePct) ? 1 : 0
  try {
    db.exec('BEGIN IMMEDIATE')
    const r = db.prepare(`INSERT INTO submissions (vendor_id, material, price, currency, per, effective_date, reason,
      previous_price, previous_currency, previous_per, change_pct, large_change, status, submitted_by, submitted_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'pending', ?, ?)`).run(user.vendorId, input.material, D(input.price).toString(),
      input.currency, input.per, input.effectiveDate, input.reason.trim(), prev?.price ?? null, prev?.currency ?? null,
      prev?.per ?? null, pct === null ? null : fix(pct, 2), large, user.id, nowIso())
    const id = Number(r.lastInsertRowid)
    auditRow(db, { userId: user.id, email: user.email, action: 'submit', entity: 'submissions', entityId: id,
      oldValue: prev, newValue: { material: input.material, price: input.price, currency: input.currency, per: input.per,
        effectiveDate: input.effectiveDate, changePct: pct === null ? null : fix(pct, 2), largeChange: !!large },
      reason: input.reason.trim(), requestId })
    db.exec('COMMIT')
    return db.prepare('SELECT * FROM submissions WHERE id = ?').get(id)
  }
  catch (e) {
    try { db.exec('ROLLBACK') } catch { /* already rolled back */ }
    if (String(e.message).includes('UNIQUE')) throw new WorkflowError(409, 'You already have a pending submission for this item and effective date. Wait for the decision or choose another date.')
    throw e
  }
}

export function decide(db, user, id, decision, reason, { requestId = null } = {}) {
  if (user.role !== 'item_manager') throw new WorkflowError(403, 'Only item managers can approve or reject')
  const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id)
  if (!s) throw new WorkflowError(404, 'Submission not found')
  if (s.status !== 'pending') throw new WorkflowError(409, `This submission is already ${s.status}`)
  db.exec('BEGIN IMMEDIATE')
  try {
    const r = db.prepare(`UPDATE submissions SET status = ?, decided_by = ?, decided_at = ?, decision_reason = ?
      WHERE id = ? AND status = 'pending'`).run(decision, user.id, nowIso(), reason.trim(), id)
    if (r.changes !== 1) throw new WorkflowError(409, 'Someone else decided this submission first')
    auditRow(db, { userId: user.id, email: user.email, action: decision === 'approved' ? 'approve' : 'reject',
      entity: 'submissions', entityId: id, oldValue: { status: 'pending' }, newValue: { status: decision }, reason, requestId })
    if (decision === 'approved') {
      auditRow(db, { userId: user.id, email: user.email, action: 'price_change', entity: 'prices',
        entityId: `${s.vendor_id}/${s.material}`,
        oldValue: s.previous_price ? { price: s.previous_price, currency: s.previous_currency, per: s.previous_per } : null,
        newValue: { price: s.price, currency: s.currency, per: s.per, effectiveDate: s.effective_date, submission: id },
        reason: s.reason, requestId })
    }
    db.exec('COMMIT')
  }
  catch (e) {
    try { db.exec('ROLLBACK') } catch { /* ignore */ }
    throw e
  }
  return db.prepare('SELECT * FROM submissions WHERE id = ?').get(id)
}
