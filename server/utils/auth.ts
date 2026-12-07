import type { H3Event } from 'h3'

export type Role = 'supplier' | 'item_manager' | 'procurement' | 'admin'
export interface SessionUser { id: number, email: string, name: string, role: Role, vendorId: string | null }

/** PR-7: every protected route calls this. The role and supplier come from the server-side session
 *  and the database, never from the request, and a disabled account loses access at once. */
export async function requireRole(event: H3Event, ...roles: Role[]): Promise<SessionUser> {
  const session = await getUserSession(event)
  const u = session.user as SessionUser | undefined
  if (!u) throw createError({ statusCode: 401, statusMessage: 'Please sign in' })
  const row = useDb().prepare('SELECT id, email, name, role, vendor_id, active FROM users WHERE id = ?').get(u.id)
  if (!row || !row.active) {
    await clearUserSession(event)
    throw createError({ statusCode: 401, statusMessage: 'Your account is disabled' })
  }
  const user: SessionUser = { id: row.id, email: row.email, name: row.name, role: row.role, vendorId: row.vendor_id }
  event.context.userId = user.id
  if (roles.length && !roles.includes(user.role))
    throw createError({ statusCode: 403, statusMessage: 'You do not have access to this page' })
  return user
}

/** Validate a body with a zod schema; return plain-language messages on failure. */
export async function readValid<T>(event: H3Event, schema: { safeParse: (v: unknown) => any }): Promise<T> {
  const body = await readBody(event).catch(() => null)
  const r = schema.safeParse(body)
  if (!r.success) {
    throw createError({ statusCode: 400, statusMessage: 'Please check the form',
      data: { errors: r.error.issues.map((i: any) => ({ field: i.path.join('.'), message: i.message })) } })
  }
  return r.data as T
}
