import { createClient } from '@supabase/supabase-js'

const supabaseUrl     = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/**
 * Browser/client-facing Supabase client.
 * Returns null if env vars are not set — all callers must guard `if (!supabase)`.
 */
export const supabase =
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('YOUR_PROJECT')
    ? createClient(supabaseUrl, supabaseAnonKey, {
        realtime: { params: { eventsPerSecond: 10 } },
      })
    : null

/**
 * Server-side admin client (for API routes).
 * Uses the service role key — NEVER expose to the browser.
 * Returns null if not configured.
 */
export function supabaseAdmin() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey || supabaseUrl.includes('YOUR_PROJECT')) return null
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })
}
