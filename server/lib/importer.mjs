// Import job (PR-9): loads items, suppliers, BOMs, SAP prices, FX and last year's BOM from the
// legacy files. Read only towards the legacy system, safe to run again (it replaces the legacy
// copy in our database and never touches submissions, users or the audit log).
// Anything SAP does not know is FLAGGED in import_flags, never dropped.
import { tx } from './db.mjs'
import { D, Decimal, fix } from './money.mjs'
import * as L from './legacy.mjs'
import { fxOn } from './costing.mjs'

export async function runImport(db, exportsDir, companyDir, runBy = 'system') {
  const missing = L.checkFolders(exportsDir, companyDir)
  if (missing.length) throw new Error('Missing legacy files: ' + missing.join(', '))
  const startedAt = new Date().toISOString()
  // read everything first (outside the transaction) so a bad file changes nothing
  const vendors = L.readVendors(exportsDir)
  const materials = L.readMaterials(exportsDir)
  const bom = L.readBom(exportsDir)
  const costed = L.readCostedBom(exportsDir)
  const prices = L.readPriceConditions(exportsDir)
  const fx = L.readFx(exportsDir)
  const old = await L.readOldBoms(companyDir)

  return tx(db, () => {
    const run = db.prepare('INSERT INTO import_runs (started_at, run_by, files_json) VALUES (?, ?, ?)')
      .run(startedAt, runBy, JSON.stringify({ exportsDir, companyDir }))
    const runId = Number(run.lastInsertRowid)
    const flag = db.prepare('INSERT INTO import_flags (run_id, kind, detail) VALUES (?, ?, ?)')
    const vendorIds = new Set(vendors.map(v => v.id)); const matIds = new Set(materials.map(m => m.id))

    db.prepare('UPDATE vendors SET in_sap = 0').run()
    const upV = db.prepare(`INSERT INTO vendors (id, name, country, city, currency, in_sap) VALUES (?,?,?,?,?,1)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, country=excluded.country, city=excluded.city,
      currency=excluded.currency, in_sap=1`)
    for (const v of vendors) upV.run(v.id, v.name, v.country, v.city, v.currency)
    for (const v of db.prepare('SELECT id, name FROM vendors WHERE in_sap = 0').all())
      flag.run(runId, 'VENDOR_NO_LONGER_IN_SAP', `${v.id} ${v.name}`)

    const upM = db.prepare(`INSERT INTO materials (id, type, grp, description, uom) VALUES (?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET type=excluded.type, grp=excluded.grp, description=excluded.description, uom=excluded.uom`)
    for (const m of materials) upM.run(m.id, m.type, m.grp, m.description, m.uom)

    for (const tbl of ['bom', 'costed_bom', 'costed_totals', 'sap_prices', 'fx_rates', 'old_bom', 'old_bom_totals'])
      db.prepare(`DELETE FROM ${tbl}`).run()

    const iB = db.prepare('INSERT OR REPLACE INTO bom VALUES (?,?,?,?,?,?,?)')
    for (const b of bom) {
      if (!matIds.has(b.component)) flag.run(runId, 'ITEM_NOT_IN_SAP_MATERIALS', `${b.component} in BOM of ${b.product} (${b.src})`)
      iB.run(b.product, b.itemNo, b.component, b.qty, b.uom, b.validFrom, b.src)
    }
    const iC = db.prepare('INSERT OR REPLACE INTO costed_bom VALUES (?,?,?,?,?,?,?,?)')
    const descs = {}
    for (const c of costed.lines) {
      descs[c.product] = c.description
      iC.run(c.product, c.component, c.qty, c.unitCost, c.value, c.currency, costed.costingDate, c.src)
    }
    const iT = db.prepare('INSERT INTO costed_totals VALUES (?,?,?,?,?,?)')
    for (const [p, tot] of Object.entries(costed.totals)) {
      const sum = costed.lines.filter(l => l.product === p).reduce((s, l) => s.add(l.value), D(0))
      if (!sum.eq(tot.total)) flag.run(runId, 'SAP_SUBTOTAL_MISMATCH', `${p}: lines ${sum} vs subtotal ${tot.total}`)
      iT.run(p, descs[p] || '', tot.total, tot.currency, costed.costingDate, tot.src)
    }
    const iP = db.prepare('INSERT OR REPLACE INTO sap_prices VALUES (?,?,?,?,?,?,?,?)')
    for (const p of prices) {
      if (!vendorIds.has(p.vendorId)) flag.run(runId, 'VENDOR_NOT_IN_SAP_MASTER', `${p.vendorId} ${p.vendorName} (${p.src})`)
      if (!matIds.has(p.material)) flag.run(runId, 'ITEM_NOT_IN_SAP_MATERIALS', `${p.material} (${p.src})`)
      iP.run(p.vendorId, p.material, p.price, p.currency, p.per, p.validFrom, p.validTo, p.src)
    }
    const iF = db.prepare('INSERT OR REPLACE INTO fx_rates VALUES (?,?,?,?)')
    for (const f of fx) iF.run(f.currency, f.validFrom, f.myrPerUnit, f.src)
    const iO = db.prepare('INSERT OR REPLACE INTO old_bom VALUES (?,?,?,?,?,?,?)')
    const iOT = db.prepare('INSERT INTO old_bom_totals VALUES (?,?,?,?,?)')
    for (const o of old) {
      if (!costed.totals[o.product]) flag.run(runId, 'OLD_BOM_PRODUCT_NOT_IN_SAP', `${o.product} (${o.file})`)
      for (const l of o.lines) iO.run(o.product, l.component, l.description, l.qty, l.unitCost, l.extCost, l.src)
      iOT.run(o.product, o.total, o.costingDate, JSON.stringify(o.fx), o.totalSrc)
    }
    for (const p of Object.keys(costed.totals))
      if (!old.some(o => o.product === p)) flag.run(runId, 'NO_OLD_BOM_FOR_PRODUCT', p)

    // SAP costs with unrounded prices but exports them rounded to 2 decimals. Measure the difference
    // per item on the costing date and keep it, so our re-costing reproduces SAP exactly (docs/costing.md).
    const setAdj = db.prepare('UPDATE materials SET rounding_adj = ? WHERE id = ?')
    const seen = new Set()
    for (const c of costed.lines) {
      if (seen.has(c.component)) continue
      seen.add(c.component)
      const recs = prices.filter(p => p.material === c.component && p.validFrom <= costed.costingDate && costed.costingDate <= p.validTo)
      if (!recs.length) { flag.run(runId, 'NO_SAP_PRICE_FOR_COSTED_ITEM', c.component); continue }
      const avg = recs.reduce((s, p) => s.add(D(p.price).div(p.per).mul(fxOn(db, p.currency, costed.costingDate))), D(0)).div(recs.length)
      // SAP's unrounded unit cost lies inside the rounding range of its unit cost (5 dp) AND of every
      // line value it produced (qty x unit, 4 dp). Take the middle of where all those ranges overlap.
      let lo = D(c.unitCost).sub('0.000005'); let hi = D(c.unitCost).add('0.000005')
      for (const l of costed.lines.filter(x => x.component === c.component)) {
        lo = Decimal.max(lo, D(l.value).sub('0.00005').div(l.qty))
        hi = Decimal.min(hi, D(l.value).add('0.00005').div(l.qty))
      }
      if (lo.gt(hi)) flag.run(runId, 'SAP_ROUNDING_INCONSISTENT', c.component)
      setAdj.run(fix(lo.add(hi).div(2).sub(avg), 10), c.component)
    }
    const counts = { vendors: vendors.length, materials: materials.length, bomLines: bom.length,
      costedLines: costed.lines.length, products: Object.keys(costed.totals).length, sapPrices: prices.length,
      fxRates: fx.length, oldBoms: old.length,
      flags: Number(db.prepare('SELECT COUNT(*) n FROM import_flags WHERE run_id = ?').get(runId).n) }
    db.prepare('UPDATE import_runs SET finished_at = ?, ok = 1, counts_json = ? WHERE id = ?')
      .run(new Date().toISOString(), JSON.stringify(counts), runId)
    return { runId, counts }
  })
}
