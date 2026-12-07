import { z } from 'zod'

const schema = z.object({ active: z.boolean().optional(), unlock: z.boolean().optional() })

export default defineEventHandler(async (event) => {
  const admin = await requireRole(event, 'admin')
  const id = Number(getRouterParam(event, 'id'))
  const b = await readValid<{ active?: boolean, unlock?: boolean }>(event, schema)
  const db = useDb()
  const u = db.prepare('SELECT id, email, active FROM users WHERE id = ?').get(id)
  if (!u) throw createError({ statusCode: 404, statusMessage: 'Account not found' })
  if (u.id === admin.id && b.active === false) throw createError({ statusCode: 400, statusMessage: 'You cannot disable your own account' })
  if (b.active !== undefined) {
    db.prepare('UPDATE users SET active = ? WHERE id = ?').run(b.active ? 1 : 0, id)
    audit(event, b.active ? 'account_enabled' : 'account_disabled', { userId: admin.id, email: admin.email,
      entity: 'users', entityId: id, oldValue: { active: !!u.active }, newValue: { active: b.active } })
  }
  if (b.unlock) {
    db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(id)
    audit(event, 'account_unlocked', { userId: admin.id, email: admin.email, entity: 'users', entityId: id })
  }
  return { ok: true }
})
