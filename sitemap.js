/**
 * app/sitemap.js — Dynamic sitemap
 *
 * Fetches open wantd_requests and verified sellers from Supabase.
 * Falls back to static-only if Supabase is not configured.
 * Uses the service-role client so RLS doesn't filter public records.
 */
import { createClient } from '@supabase/supabase-js'

const SITE_URL      = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.wantd.in'
const SUPABASE_URL  = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY   = process.env.SUPABASE_SERVICE_ROLE_KEY

function getAdminClient() {
  if (!SUPABASE_URL || !SERVICE_KEY || SUPABASE_URL.includes('YOUR_PROJECT')) return null
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })
}

export default async function sitemap() {
  const now = new Date().toISOString()

  // ── Static pages ──────────────────────────────────────────────────────────
  const staticPages = [
    { url: SITE_URL,                     lastModified: now, changeFrequency: 'daily',   priority: 1.0 },
    { url: `${SITE_URL}/browse`,         lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${SITE_URL}/feed`,           lastModified: now, changeFrequency: 'hourly',  priority: 0.9 },
    { url: `${SITE_URL}/post`,           lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/about`,          lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/contact`,        lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/privacy`,        lastModified: now, changeFrequency: 'yearly',  priority: 0.3 },
    { url: `${SITE_URL}/terms`,          lastModified: now, changeFrequency: 'yearly',  priority: 0.3 },
    { url: `${SITE_URL}/refund`,         lastModified: now, changeFrequency: 'yearly',  priority: 0.3 },
    { url: `${SITE_URL}/grievance`,      lastModified: now, changeFrequency: 'yearly',  priority: 0.3 },
  ]

  const db = getAdminClient()
  if (!db) return staticPages

  // ── Dynamic: open wants ────────────────────────────────────────────────────
  let wantPages = []
  try {
    const { data: wants } = await db
      .from('wantd_requests')
      .select('id, updated_at')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(1000)

    wantPages = (wants || []).map((w) => ({
      url:             `${SITE_URL}/want/${w.id}`,
      lastModified:    w.updated_at || now,
      changeFrequency: 'daily',
      priority:        0.7,
    }))
  } catch (err) {
    console.warn('[sitemap] Could not fetch wants:', err.message)
  }

  // ── Dynamic: verified seller profiles ─────────────────────────────────────
  let sellerPages = []
  try {
    const { data: sellers } = await db
      .from('users')
      .select('id, updated_at')
      .eq('seller_verified', true)
      .limit(500)

    sellerPages = (sellers || []).map((s) => ({
      url:             `${SITE_URL}/seller/${s.id}`,
      lastModified:    s.updated_at || now,
      changeFrequency: 'weekly',
      priority:        0.6,
    }))
  } catch (err) {
    console.warn('[sitemap] Could not fetch sellers:', err.message)
  }

  return [...staticPages, ...wantPages, ...sellerPages]
}
