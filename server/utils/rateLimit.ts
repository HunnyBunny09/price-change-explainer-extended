// Simple in-memory fixed-window rate limiter (one server process). Designed: Redis for several instances.
const buckets = new Map<string, { n: number, reset: number }>()

export function hit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const b = buckets.get(key)
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return true }
  b.n += 1
  return b.n <= limit
}

export function clientIp(event: any): string {
  return getRequestIP(event, { xForwardedFor: true }) || 'unknown'
}
