// Turn workflow errors into HTTP errors with plain-language messages.
export function asHttp<T>(fn: () => T): T {
  try { return fn() }
  catch (e: any) {
    if (e?.status) throw createError({ statusCode: e.status, statusMessage: e.message })
    throw e
  }
}
