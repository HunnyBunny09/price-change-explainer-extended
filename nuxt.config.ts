// Nuxt configuration. Every setting comes from environment variables (NUXT_*), see .env.example.
// runtimeConfig (not .public) stays on the server: the AI key never reaches the browser.
export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  modules: ['nuxt-auth-utils', '@nuxt/eslint'],
  devtools: { enabled: false },
  css: ['~/assets/main.css'],
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Supplier price portal - Randicor Epic',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    },
  },
  runtimeConfig: {
    llmApiKey: '',
    llmModel: 'gpt-6-luna',
    llmTimeoutMs: 30000,
    aiDailyBudgetUsd: 1,
    aiPerUserPerHour: 20,
    dbPath: './data/app.sqlite',
    legacyExportsDir: '',
    legacyCompanyDir: '',
    adminEmail: '',
    adminInitialPassword: '',
    largeChangePct: 30,
    apiRatePerMin: 300, // per IP address
    loginRatePerMin: 10, // per IP address
    session: {
      // nuxt-auth-utils reads NUXT_SESSION_PASSWORD; cookie flags set here
      cookie: { httpOnly: true, sameSite: 'lax', secure: false },
      maxAge: 60 * 60 * 8,
    },
  },
  nitro: {
    externals: { external: ['node:sqlite'] },
  },
  typescript: { strict: true },
})
