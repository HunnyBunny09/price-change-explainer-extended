// Re-costing (code only, never the AI). SAP's rule, stated on the old BOM sheets and verified
// against the costed BOM export: unit cost = simple average over the item's suppliers of
// price / per x exchange rate (MYR) valid on the costing date. Line value = qty x unit cost,
// rounded to 4 decimals as in SAP; product cost = sum of line values.
import { D, fix } from './money.mjs'

export function fxOn(db, currency, date) {
  if (currency === 'MYR') return D(1)
  const r = db.prepare('SELECT myr_per_unit FROM fx_rates WHERE currency = ? AND valid_from <= ? ORDER BY valid_from DESC LIMIT 1')
    .get(currency, date)
  if (!r) throw new Error(`No exchange rate for ${currency} on ${date}`)
  return D(r.myr_per_unit)
}

export function costingDate(db) {
  return db.prepare('SELECT MAX(costing_date) d FROM costed_totals').get()?.d
}

/** The price SAP uses for this supplier and item on a date (info record). */
function sapPrice(db, vendorId, material, date) {
  return db.prepare(`SELECT * FROM sap_prices WHERE vendor_id = ? AND material = ? AND valid_from <= ?
    ORDER BY valid_from DESC LIMIT 1`).get(vendorId, material, date)
}

/** Latest submission that applies on the date (approved; optionally also pending, as a 'what if'). */
function submissionFor(db, vendorId, material, date, includePending) {
  const st = includePending ? "('approved','pending')" : "('approved')"
  return db.prepare(`SELECT s.*, u.email AS submitted_by_email FROM submissions s JOIN users u ON u.id = s.submitted_by
    WHERE s.vendor_id = ? AND s.material = ? AND s.status IN ${st} AND s.effective_date <= ?
    ORDER BY s.effective_date DESC, s.id DESC LIMIT 1`).get(vendorId, material, date)
}

export function suppliersOf(db, material, date) {
  return db.prepare(`SELECT DISTINCT p.vendor_id, v.name FROM sap_prices p JOIN vendors v ON v.id = p.vendor_id
    WHERE p.material = ? AND p.valid_from <= ? AND p.valid_to >= ? ORDER BY v.name`).all(material, date, date)
}

export function unitCost(db, material, date, { useSubmissions = true, includePending = false, fxDate = date } = {}) {
  const sups = suppliersOf(db, material, date)
  if (!sups.length) throw new Error(`No supplier price for item ${material} on ${date}`)
  const rows = sups.map(({ vendor_id: vid, name }) => {
    const sap = sapPrice(db, vid, material, date)
    const sub = useSubmissions ? submissionFor(db, vid, material, date, includePending) : null
    const useSub = sub && (!sap || sub.effective_date >= sap.valid_from)
    const price = useSub ? sub.price : sap.price
    const per = useSub ? sub.per : sap.per
    const cur = useSub ? sub.currency : sap.currency
    const myr = D(price).div(per).mul(fxOn(db, cur, fxDate))
    const sapMyr = D(sap.price).div(sap.per).mul(fxOn(db, sap.currency, fxDate))
    return { vendorId: vid, supplier: name, currency: cur, per: String(per), price: String(price),
      sapPrice: sap.price, sapPer: sap.per, sapCurrency: sap.currency, sapSource: sap.src,
      changePct: D(sap.price).isZero() ? null : fix(D(price).div(per).sub(D(sap.price).div(sap.per)).div(D(sap.price).div(sap.per)).mul(100), 2),
      myrPerUnit: fix(myr, 6), sapMyrPerUnit: fix(sapMyr, 6),
      submission: useSub ? { id: sub.id, status: sub.status, effectiveDate: sub.effective_date, reason: sub.reason,
        submittedAt: sub.submitted_at, decidedAt: sub.decided_at,
        largeChange: !!sub.large_change } : null }
  })
  const adj = D(db.prepare('SELECT rounding_adj FROM materials WHERE id = ?').get(material)?.rounding_adj ?? 0)
  const avg = rows.reduce((s, r) => s.add(r.myrPerUnit), D(0)).div(rows.length)
  // rounding adjustment applies to SAP's own prices only (it is the rounding of the export)
  return { unit: D(avg).add(adj), suppliers: rows, adj: adj.toString() }
}

/**
 * @param {any} db
 * @param {string} product
 * @param {{ asOf?: string, useSubmissions?: boolean, includePending?: boolean }} [opts]
 */
export function recost(db, product, { asOf, useSubmissions = true, includePending = false } = {}) {
  const cd = costingDate(db)
  const date = asOf || cd
  const lines = db.prepare(`SELECT c.*, m.description FROM costed_bom c JOIN materials m ON m.id = c.component
    WHERE c.product = ? ORDER BY c.component`).all(product)
  if (!lines.length) throw new Error(`Product ${product} is not in the SAP costed BOM`)
  const head = db.prepare('SELECT * FROM costed_totals WHERE product = ?').get(product)
  const oldTot = db.prepare('SELECT * FROM old_bom_totals WHERE product = ?').get(product)
  let total = D(0)
  const items = lines.map((l) => {
    const u = unitCost(db, l.component, date, { useSubmissions, includePending })
    const value = D(l.qty).mul(u.unit).toDecimalPlaces(4)
    total = total.add(value)
    const old = db.prepare('SELECT * FROM old_bom WHERE product = ? AND component = ?').get(product, l.component)
    return { component: l.component, description: l.description, qty: l.qty,
      unitOld: old?.unit_cost ?? null, unitSap: l.unit_cost, unitNew: fix(u.unit, 5),
      valueOld: old?.ext_cost ?? null, valueSap: l.value, valueNew: fix(value, 4),
      vsSap: fix(value.sub(l.value), 4), vsOld: old ? fix(value.sub(old.ext_cost), 4) : null,
      sources: { sap: l.source, old: old?.source ?? null }, suppliers: u.suppliers }
  })
  return { product, description: head?.description, asOf: date, sapCostingDate: cd,
    includePending, totalNew: fix(total, 4), totalSap: head?.total, totalOld: oldTot?.total ?? null,
    changeVsSap: fix(total.sub(head.total), 4), changeVsOld: oldTot ? fix(total.sub(oldTot.total), 4) : null,
    pctVsOld: oldTot ? fix(total.sub(oldTot.total).div(oldTot.total).mul(100), 2) : null,
    sources: { sap: head?.source, old: oldTot?.source }, items }
}

/** Check that our re-costing, with no submissions, reproduces SAP's costed BOM. */
export function reproduceSap(db, product) {
  const r = recost(db, product, { useSubmissions: false })
  const lineDiffs = r.items.filter(i => i.valueNew !== D(i.valueSap).toFixed(4))
    .map(i => ({ component: i.component, ours: i.valueNew, sap: i.valueSap }))
  return { product, ours: r.totalNew, sap: D(r.totalSap).toFixed(4), ok: r.totalNew === D(r.totalSap).toFixed(4) && !lineDiffs.length, lineDiffs }
}
