// Replaces src/lib/supabase.ts in the demo build (see vite.config.ts): the
// app runs entirely in the browser on invented sample data.
import type { SupabaseClient } from '@supabase/supabase-js'
import { demoClient } from './client'

export { unwrap } from '@/lib/unwrap'

export const isSupabaseConfigured = true
export const isDemo = true

export const supabase = demoClient as unknown as SupabaseClient
