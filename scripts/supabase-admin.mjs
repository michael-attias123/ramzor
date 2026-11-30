// A service-role Supabase client for the scripts in this folder. Reads
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or from
// .env.local (written by scripts/local.sh; for the cloud project, see
// docs/deploy.md). The key never leaves this machine.
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { env, exit } from 'node:process'

const require = createRequire(new URL('../web/package.json', import.meta.url))
const { createClient } = require('@supabase/supabase-js')

export function adminClient() {
  const envFile = new URL('../.env.local', import.meta.url)
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z_]+)=(.*)$/)
      if (m && !env[m[1]]) env[m[1]] = m[2]
    }
  }
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('חסרים SUPABASE_URL ו-SUPABASE_SERVICE_ROLE_KEY (הריצו קודם scripts/local.sh)')
    exit(1)
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
}

/** The message to show when a request to Supabase fails. */
export function explain(error) {
  return /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(String(error?.message))
    ? 'אין חיבור ל-Supabase מהמחשב הזה. אם יש פרוקסי ברשת, הריצו שוב עם NODE_USE_ENV_PROXY=1.'
    : String(error?.message ?? error)
}
