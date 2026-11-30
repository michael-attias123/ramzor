import { createClient } from '@supabase/supabase-js'

// In the demo build (`pnpm dev:demo`, `pnpm build:demo`) vite.config.ts
// resolves this module to src/demo/supabase.ts, an in-browser stand-in with
// invented sample data.

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && key)

// A placeholder keeps the module importable before .env.local exists; the app
// shows setup instructions instead of making requests in that case.
export const supabase = createClient(url ?? 'http://localhost:54321', key ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

export const isDemo = false

/** Controls only the demo build has (src/demo/supabase.ts); null in the real app. */
export interface DemoTools {
  /** Replace the demo data with one empty class of this name. */
  startEmptyClass: (name: string) => void
  /** Back to the invented sample class. */
  resetDemo: () => void
  /** True while the invented sample class is showing. */
  isSampleData: () => boolean
}
export const demoTools: DemoTools | null = null

export { unwrap } from './unwrap'
