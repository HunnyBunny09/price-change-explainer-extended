// Structured logs: one JSON line per event on the console (stdout), with the request id.
// Never log passwords, keys, cookies or supplier contact details.
export function log(level: 'info' | 'warn' | 'error', msg: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...fields })
  if (level === 'error') console.error(line)
  else console.log(line)
}
