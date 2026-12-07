import type { H3Event } from 'h3'

// Append-only audit trail (PR-4). The table has triggers that refuse UPDATE and DELETE.
export function audit(event: H3Event | null, action: string, d: {
  userId?: number | null, email?: string | null, entity?: string, entityId?: string | number,
  oldValue?: unknown, newValue?: unknown, reason?: string | null } = {}) {
  const j = (v: unknown) => (v === undefined || v === null ? null : typeof v === 'string' ? v : JSON.stringify(v))
  useDb().prepare(`INSERT INTO audit_log (at, user_id, user_email, action, entity, entity_id, old_value, new_value, reason, request_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(new Date().toISOString(), d.userId ?? null, d.email ?? null, action,
    d.entity ?? null, d.entityId === undefined ? null : String(d.entityId), j(d.oldValue), j(d.newValue),
    d.reason ?? null, (event?.context.requestId as string) ?? null)
}
