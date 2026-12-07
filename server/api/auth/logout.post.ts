export default defineEventHandler(async (event) => {
  const s = await getUserSession(event)
  const u = s.user as any
  if (u) audit(event, 'logout', { userId: u.id, email: u.email })
  await clearUserSession(event)
  return { ok: true }
})
