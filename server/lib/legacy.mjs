// Readers for the legacy system's files. Read only: nothing here writes to the legacy folders.
// SAP list exports: page headers repeat, '*' subtotal rows, comma decimals, trailing minus,
// '1.000' = 1000, TCURR dates stored inverted (99999999 - YYYYMMDD).
import { readFileSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import { D } from './money.mjs'

const MAX_BYTES = 10 * 1024 * 1024
export const EXPORT_FILES = ['SAP_EXPORT_COSTED_BOM.csv', 'SAP_EXPORT_BOM.csv', 'SAP_EXPORT_PRICE_CONDITIONS.csv',
  'SE16_LFA1.txt', 'SE16_MARA.txt', 'SE16_TCURR.txt']

function readText(path) {
  const st = statSync(path)
  if (st.size === 0 || st.size > MAX_BYTES) throw new Error(`${path}: empty or larger than 10 MB`)
  return readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
}
const lines = text => text.split(/\r?\n/)
const t = s => (s ?? '').toString().replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
export const matId = s => t(s).replace(/^0+/, '') || t(s)

export function sapNumber(s) {
  let v = t(s)
  if (!v) return null
  const neg = v.endsWith('-')
  v = v.replace(/-$/, '').replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(v)) return null
  return neg ? D(v).neg().toString() : D(v).toString()
}

export function sapDate(s) { // 01.12.2026 -> 2026-12-01
  const m = t(s).match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

export function invertedDate(g) {
  const v = String(99999999 - Number(g))
  return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : null
}

function semicolonRows(name, dir, minCols) {
  const out = []
  lines(readText(join(dir, name))).forEach((l, i) => {
    const f = l.split(';').map(t)
    if (f.length >= minCols) out.push({ f, src: `${name}:${i + 1}` })
  })
  return out
}

export function readCostedBom(dir) {
  const rows = semicolonRows('SAP_EXPORT_COSTED_BOM.csv', dir, 10)
  const header = readText(join(dir, 'SAP_EXPORT_COSTED_BOM.csv')).match(/Costing date:\s*(\d{2}\.\d{2}\.\d{4})/)
  const costingDate = header ? sapDate(header[1]) : null
  const lines_ = []; const totals = {}
  for (const { f, src } of rows) {
    if (/^\d{18}$/.test(f[0])) {
      lines_.push({ product: matId(f[0]), description: f[1], itemNo: f[2], component: matId(f[3]),
        componentDesc: f[4], qty: sapNumber(f[5]), uom: f[6], unitCost: sapNumber(f[7]), value: sapNumber(f[8]),
        currency: f[9], src })
    }
    else if (f[0] === '*' && /Material cost/.test(f[4])) {
      const p = matId(f[4].match(/(\d{6,18})/)[1])
      totals[p] = { total: sapNumber(f[8]), currency: f[9], src }
    }
  }
  return { lines: lines_, totals, costingDate }
}

export function readBom(dir) {
  return semicolonRows('SAP_EXPORT_BOM.csv', dir, 8).filter(r => /^\d{18}$/.test(r.f[0])).map(({ f, src }) => ({
    product: matId(f[0]), itemNo: f[2], component: matId(f[3]), qty: sapNumber(f[5]), uom: f[6],
    validFrom: sapDate(f[7]), src }))
}

export function readPriceConditions(dir) {
  return semicolonRows('SAP_EXPORT_PRICE_CONDITIONS.csv', dir, 11).filter(r => /^\d{6,10}$/.test(r.f[0]))
    .map(({ f, src }) => ({ vendorId: matId(f[0]), vendorName: f[1], material: matId(f[2]), price: sapNumber(f[4]),
      currency: f[5], per: sapNumber(f[6]) || '1', validFrom: sapDate(f[8]), validTo: sapDate(f[9]), src }))
}

function se16(name, dir) {
  const ls = lines(readText(join(dir, name)))
  let header = null; const out = []
  ls.forEach((l, i) => {
    const f = l.split('\t').map(t)
    if (!header) {
      if (f.length > 1 && f.every(c => !c || c === c.toUpperCase())) header = f
      return
    }
    if (f.length === header.length && f.some(Boolean)) out.push({ ...Object.fromEntries(header.map((h, k) => [h, f[k]])), _src: `${name}:${i + 1}` })
  })
  return out
}

export const readVendors = dir => se16('SE16_LFA1.txt', dir).map(r => ({ id: matId(r.LIFNR), name: r.NAME1,
  country: r.LAND1, city: r.ORT01, currency: r.WAERS }))
export const readMaterials = dir => se16('SE16_MARA.txt', dir).map(r => ({ id: matId(r.MATNR), type: r.MTART,
  grp: r.MATKL, description: r.MAKTX, uom: r.MEINS }))
export const readFx = dir => se16('SE16_TCURR.txt', dir).filter(r => r.TCURR === 'MYR').map(r => ({
  currency: r.FCURR, validFrom: invertedDate(r.GDATU),
  myrPerUnit: D(r.UKURS).mul(r.TFACT || 1).div(r.FFACT || 1).toString(), src: r._src }))

const cellVal = c => (c && typeof c === 'object' && 'result' in c ? c.result : c) // never evaluate formulas

export async function readOldBoms(companyDir) {
  const folder = join(companyDir, 'Old Product Bom')
  const out = []
  for (const name of readdirSync(folder).filter(n => n.endsWith('.xlsx') && !n.startsWith('~$')).sort()) {
    const path = join(folder, name)
    readText(path) // size check
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(path)
    const ws = wb.worksheets[0]
    const v = (r, c) => cellVal(ws.getRow(r).getCell(c).value)
    const costingDate = v(3, 7) instanceof Date ? v(3, 7).toISOString().slice(0, 10) : null
    const bom = { product: matId(v(2, 3)), file: name, costingDate, lines: [], total: null, totalSrc: '', fx: {} }
    for (let r = 8; r <= ws.rowCount; r++) {
      const a = t(v(r, 1)); const b = t(v(r, 2))
      if (/^\d{6}$/.test(b)) {
        bom.lines.push({ component: b, description: t(v(r, 3)), qty: D(v(r, 4) ?? 1).toString(),
          unitCost: D(v(r, 12)).toString(), extCost: D(v(r, 13)).toString(), src: `${name}|${ws.name}|row ${r}` })
      }
      else if (/^TOTAL MATERIAL COST/i.test(a)) {
        bom.total = D(v(r, 13)).toString(); bom.totalSrc = `${name}|${ws.name}|row ${r}`
      }
    }
    const fxs = wb.getWorksheet('FX Rates')
    if (fxs) {
      for (let r = 3; r <= fxs.rowCount; r++) {
        const cur = t(cellVal(fxs.getRow(r).getCell(1).value)); const rate = cellVal(fxs.getRow(r).getCell(2).value)
        if (cur && rate != null) bom.fx[cur.toUpperCase()] = D(rate).toString()
      }
    }
    out.push(bom)
  }
  return out
}

export function checkFolders(exportsDir, companyDir) {
  const missing = []
  for (const f of EXPORT_FILES) { try { statSync(join(exportsDir, f)) } catch { missing.push(f) } }
  try { statSync(join(companyDir, 'Old Product Bom')) } catch { missing.push('Old Product Bom/') }
  return missing
}
