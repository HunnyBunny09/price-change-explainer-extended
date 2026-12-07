// Plain-language error text from a failed $fetch (server messages are written for users).
export function errorText(e: any): string {
  const errs = e?.data?.data?.errors
  if (Array.isArray(errs) && errs.length) return errs.map((x: any) => x.message).join(' ')
  return e?.data?.statusMessage || e?.statusMessage || 'Something went wrong. Please try again.'
}
export function fieldErrors(e: any): Record<string, string> {
  const out: Record<string, string> = {}
  for (const x of e?.data?.data?.errors || []) out[x.field] = x.message
  return out
}
export const roleHome: Record<string, string> = { supplier: '/supplier', item_manager: '/manager', procurement: '/procurement', admin: '/admin' }
