# How SAP costs a BOM, and how we reproduce it

Found from CS03 and the exported files, and stated on every `Old Product Bom` sheet:

> unit cost of an item = simple average, over all of the item's suppliers, of price / per x exchange rate (MYR)
> valid on the costing date; line value = quantity x unit cost (4 decimals); product cost = sum of line values.

Checked: with SAP's own prices (`SAP_EXPORT_PRICE_CONDITIONS.csv`) and rates (`SE16_TCURR.txt`, the dates are stored
inverted: 99999999 - YYYYMMDD) this rule gives SAP's costed BOM to within a fraction of a cent.

**The remaining difference is rounding in the export, not the rule.** SAP prints info-record prices with 2 decimals,
but costs with the full price (for example the supplier quoted 0.5306 USD; the export shows 0,53). So during the
import we measure, per item, the difference between SAP's unrounded unit cost and the average of the rounded
prices. SAP's unrounded unit cost is pinned down from both its 5-decimal unit cost and every 4-decimal line value
it produced (the middle of the overlap of their rounding ranges). This "rounding adjustment" (at most 0.011 MYR per
unit) is stored per item and added to the re-costing.

Result: before any submission, our re-costing reproduces SAP's costed BOM **exactly, line by line, for all 12
products** (`npm run import` prints `"reproducesSap": true`; tested in `tests/costing.test.mjs`; shown on the
procurement page as a green check).

An approved submission replaces that supplier's SAP price from its effective date; the other suppliers keep SAP's
price; the exchange rate is the latest one in SAP on the "as of" date.
