// npm run sample -- <exports_dir> <company_dir> : cut the legacy files down to 3 products (same layout)
// for sample_data/. Source files are only read. Evaluation products 200007, 200011, 200012 are left out.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [exp, comp] = process.argv.slice(2).map(p => resolve(p))
if (!exp || !comp) { console.error('usage: node scripts/make-sample.mjs <exports_dir> <company_dir>'); process.exit(1) }
const PRODUCTS = new Set(['200001', '200002', '200003'])
const OUT = resolve('sample_data')
// files are overwritten in place (no delete needed)
mkdirSync(join(OUT, 'exports'), { recursive: true }); mkdirSync(join(OUT, 'company_files', 'Old Product Bom'), { recursive: true })
const strip = s => s.trim().replace(/^0+/, '')
const read = n => readFileSync(join(exp, n), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
const items = new Set()
for (const l of read('SAP_EXPORT_BOM.csv')) {
  const f = l.split(';'); if (/^\d{18}$/.test(f[0]) && PRODUCTS.has(strip(f[0]))) items.add(strip(f[3]))
}
const keepBom = (l) => {
  const f = l.split(';')
  if (/^\d{18}$/.test(f[0])) return PRODUCTS.has(strip(f[0]))
  if (f[0] === '*') { const m = l.match(/(\d{18})/); return !!m && PRODUCTS.has(strip(m[1])) }
  return true
}
for (const n of ['SAP_EXPORT_BOM.csv', 'SAP_EXPORT_COSTED_BOM.csv'])
  writeFileSync(join(OUT, 'exports', n), read(n).filter(keepBom).join('\r\n'))
writeFileSync(join(OUT, 'exports', 'SAP_EXPORT_PRICE_CONDITIONS.csv'), read('SAP_EXPORT_PRICE_CONDITIONS.csv')
  .filter(l => { const f = l.split(';'); return /^\d{10}$/.test(f[0]) ? items.has(strip(f[2])) : f[0] !== '*' }).join('\r\n'))
const mara = read('SE16_MARA.txt').filter(l => !/^\d{18}\t/.test(l) || items.has(strip(l.split('\t')[0])) || PRODUCTS.has(strip(l.split('\t')[0])))
const n = mara.filter(l => /^\d{18}\t/.test(l)).length
writeFileSync(join(OUT, 'exports', 'SE16_MARA.txt'), mara.map(l => l.replace(/(Number of entries selected:\s+)\d+/, `$1${n}`)).join('\r\n'))
for (const f of ['SE16_LFA1.txt', 'SE16_TCURR.txt']) cpSync(join(exp, f), join(OUT, 'exports', f))
for (const f of readdirSync(join(comp, 'Old Product Bom')))
  if ([...PRODUCTS].some(p => f.includes(`_${p}_`))) cpSync(join(comp, 'Old Product Bom', f), join(OUT, 'company_files', 'Old Product Bom', f))
console.log(`sample_data: ${PRODUCTS.size} products, ${items.size} items`)
