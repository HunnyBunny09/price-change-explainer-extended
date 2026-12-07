import bcrypt from 'bcryptjs'
import { newUserSchema } from '#shared/schemas'

export default defineEventHandler(async (event) => {
  const admin = await requireRole(event, 'admin')
  const b = await readValid<any>(event, newUserSchema)
  const db = useDb()
  if (b.vendorId && !db.prepare('SELECT 1 FROM vendors WHERE id = ? AND in_sap = 1').get(b.vendorId))
    throw createError({ statusCode: 400, statusMessage: 'That supplier is not in SAP' })
  try {
    const r = db.prepare('INSERT INTO users (email, name, password_hash, role, vendor_id, created_at) VALUES (?,?,?,?,?,?)')
      .run(b.email, b.name, bcrypt.hashSync(b.password, 12), b.role, b.vendorId || null, new Date().toISOString())
    audit(event, 'account_created', { userId: admin.id, email: admin.email, entity: 'users', entityId: Number(r.lastInsertRowid),
      newValue: { email: b.email, role: b.role, vendorId: b.vendorId || null } })
    setResponseStatus(event, 201)
    return { id: Number(r.lastInsertRowid) }
  }
  catch (e: any) {
    if (String(e.message).includes('UNIQUE')) throw createError({ statusCode: 409, statusMessage: 'An account with this email already exists' })
    throw e
  }
})
