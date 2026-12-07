// Test only: provokes an unexpected error so the tests can check that no internal detail reaches
// the browser. Answers 404 unless NUXT_TEST_CRASH_ROUTE=1 (never set in production).
export default defineEventHandler(() => {
  if (process.env.NUXT_TEST_CRASH_ROUTE !== '1') throw createError({ statusCode: 404, statusMessage: 'Not found' })
  throw new Error('internal detail: /secret/path/app.sqlite password=hunter2')
})
