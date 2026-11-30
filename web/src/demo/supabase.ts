// Replaces src/lib/supabase.ts in the demo build (see vite.config.ts): the
// app runs entirely in the browser on invented sample data.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { DemoTools } from '@/lib/supabase'
import { demoClient } from './client'
import { isSampleData, resetDemo, startEmptyClass } from './store'

export { unwrap } from '@/lib/unwrap'

export const isSupabaseConfigured = true
export const isDemo = true

export const demoTools: DemoTools | null = { startEmptyClass, resetDemo, isSampleData }

export const supabase = demoClient as unknown as SupabaseClient
