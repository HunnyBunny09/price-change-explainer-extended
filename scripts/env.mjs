// Shared by the command-line scripts: load .env if present (Node's built-in loader) and resolve paths.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

if (existsSync('.env')) process.loadEnvFile('.env')
export const env = (k, d = '') => process.env[k] ?? d
export const dbPath = () => resolve(env('NUXT_DB_PATH', './data/app.sqlite'))
export const legacyDirs = () => [resolve(env('NUXT_LEGACY_EXPORTS_DIR', 'sample_data/exports')),
  resolve(env('NUXT_LEGACY_COMPANY_DIR', 'sample_data/company_files'))]
