import bcrypt from 'bcryptjs'
import { loginSchema } from '#shared/schemas'

const DUMMY = bcrypt.hashSync('timing-equaliser-not-a-password', 12)
const MAX_FAILS = 5
const LOCK_MINUTES = 15

export default defineEventHandler(async (event) => {
  const ip = clientIp(event)
  if (!hit(`login:${ip}`, Number(useRuntimeConfig().loginRatePerMin), 60_000))
    throw createError({ statusCode: 429, statusMessage: 'Too many sign-in attempts. Please wait a minute.' })
  const { email, password } = await readValid<{ email: string, password: string }>(event, loginSchema)
  const db = useDb()
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
  const now = new Date()
  if (u?.locked_until && new Date(u.locked_until) > now) {
    audit(event, 'login_refused_locked', { userId: u.id, email })
    throw createError({ statusCode: 423, statusMessage: `This account is locked after ${MAX_FAILS} failed attempts. Try again after ${LOCK_MINUTES} minutes or ask the administrator.` })
  }
  const ok = bcrypt.compareSync(password, u?.password_hash ?? DUMMY) && !!u && !!u.active
  if (!ok) {
    if (u) {
      const fails = u.failed_logins + 1
      const lock = fails >= MAX_FAILS ? new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() : null
      db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(lock ? 0 : fails, lock, u.id)
      audit(event, lock ? 'account_locked' : 'login_failed', { userId: u.id, email, newValue: { fails } })
    }
    else audit(event, 'login_failed', { email, reason: 'unknown email' })
    throw createError({ statusCode: 401, statusMessage: 'Email or password is not correct' })
  }
  db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(u.id)
  const user = { id: u.id, email: u.email, name: u.name, role: u.role, vendorId: u.vendor_id }
  await replaceUserSession(event, { user, loggedInAt: now.toISOString() })
  audit(event, 'login', { userId: u.id, email })
  return { user }
})
