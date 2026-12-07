// Export of approved prices for the item manager to enter in SAP (ME11/ME12 info records).
// We cannot write to SAP; this file is the hand-over. Columns follow SAP's own price-condition export.
const safe = (v) => {
  const s = v == null ? '' : String(v)
  const t = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? "'" + s : s // no spreadsheet formulas
  return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
}

export function approvedForSap(db, { onlyNew = true } = {}) {
  return db.prepare(`SELECT s.id, s.vendor_id, v.name vendor_name, s.material, m.description, s.price, s.currency, s.per,
      m.uom, s.effective_date, s.reason, d.email decided_by, s.decided_at, s.exported_at
    FROM submissions s JOIN vendors v ON v.id = s.vendor_id JOIN materials m ON m.id = s.material
    LEFT JOIN users d ON d.id = s.decided_by
    WHERE s.status = 'approved' ${onlyNew ? 'AND s.exported_at IS NULL' : ''} ORDER BY s.vendor_id, s.material, s.effective_date`).all()
}

export function toCsv(rows) {
  const head = ['Vendor', 'Vendor name', 'Material', 'Material description', 'Net price', 'Crcy', 'Per', 'UoM',
    'Valid from', 'Submission', 'Approved by', 'Approved at (UTC)', 'Supplier reason']
  const lines = rows.map(r => [r.vendor_id.padStart(10, '0'), r.vendor_name, r.material.padStart(18, '0'), r.description,
    r.price, r.currency, r.per, r.uom, r.effective_date.split('-').reverse().join('.'), r.id, r.decided_by, r.decided_at, r.reason]
    .map(safe).join(';'))
  return '\uFEFF' + [head.join(';'), ...lines].join('\r\n') + '\r\n'
}
