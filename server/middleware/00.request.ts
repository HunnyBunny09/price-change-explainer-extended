// Every request: an id, security headers, a size limit, an API rate limit and one structured log line.
import { randomUUID } from 'node:crypto'

const MAX_BODY = 32 * 1024

export default defineEventHandler((event) => {
  const id = randomUUID()
  event.context.requestId = id
  const start = Date.now()
  setResponseHeaders(event, {
    'X-Request-Id': id,
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  })
  const path = event.path || ''
  if (path.startsWith('/api/')) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    if (Number(getRequestHeader(event, 'content-length') || 0) > MAX_BODY)
      throw createError({ statusCode: 413, statusMessage: 'Request too large' })
    if (path !== '/api/health' && !hit(`api:${clientIp(event)}`, Number(useRuntimeConfig().apiRatePerMin), 60_000))
      throw createError({ statusCode: 429, statusMessage: 'Too many requests, please wait a minute' })
  }
  event.node.res.on('finish', () => {
    if (path.startsWith('/_nuxt') || path.startsWith('/__nuxt')) return
    log('info', 'request', { requestId: id, method: event.method, path: path.split('?')[0],
      status: event.node.res.statusCode, ms: Date.now() - start, user: event.context.userId ?? null })
  })
})
