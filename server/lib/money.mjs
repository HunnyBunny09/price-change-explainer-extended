// Exact decimal arithmetic for money (decimal.js); values are stored as decimal strings.
import Decimal from 'decimal.js'

Decimal.set({ precision: 34, rounding: Decimal.ROUND_HALF_UP })
export { Decimal }
export const D = v => new Decimal(v ?? 0)
export const fix = (v, dp = 4) => D(v).toDecimalPlaces(dp).toFixed(dp)
