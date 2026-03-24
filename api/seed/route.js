import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseServer'
import { INITIAL_REQUESTS, INITIAL_BIDS, SELLERS } from '@/lib/data'

/**
 * POST /api/seed
 *
 * Dev-only endpoint. Inserts INITIAL_REQUESTS, INITIAL_BIDS, and SELLERS
 * from lib/data.js into Supabase. Disabled in production.
 *
 * Run with: curl -X POST http://localhost:3000/api/seed
 */
export async function POST() {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Seed is disabled in production' }, { status: 403 })
  }

  const db = supabaseAdmin()
  if (!db) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 })
  }

  const results = {}

  // ── Seed wantd_requests ──────────────────────────────────────────────────
  try {
    const reqs = INITIAL_REQUESTS.map((r) => ({
      id:         String(r.id),
      title:      r.title,
      category:   r.cat,
      description: r.desc,
      budget:     r.budget,
      area:       r.area,
      condition:  r.cond,
      status:     r.status || 'open',
      urgent:     r.urgent || false,
      buyer_id:   r._buyerId || null,
      created_at: r.createdAt || new Date().toISOString(),
    }))

    const { error } = await db.from('wantd_requests').upsert(reqs, { onConflict: 'id' })
    results.requests = error ? `error: ${error.message}` : `seeded ${reqs.length} requests`
  } catch (err) {
    results.requests = `exception: ${err.message}`
  }

  // ── Seed sellers (users table) ────────────────────────────────────────────
  try {
    const sellers = SELLERS.map((s) => ({
      id:              String(s.id),
      full_name:       s.name,
      area:            s.area,
      rating:          s.rating,
      completed_sales: s.sales,
      response_time:   s.responseTime,
      seller_verified: true,
      created_at:      new Date().toISOString(),
    }))

    const { error } = await db.from('users').upsert(sellers, { onConflict: 'id' })
    results.sellers = error ? `error: ${error.message}` : `seeded ${sellers.length} sellers`
  } catch (err) {
    results.sellers = `exception: ${err.message}`
  }

  // ── Seed bids ────────────────────────────────────────────────────────────
  try {
    const allBids = []
    for (const [reqId, bidArr] of Object.entries(INITIAL_BIDS)) {
      for (const b of bidArr) {
        allBids.push({
          id:          String(b.id),
          request_id:  String(reqId),
          seller_id:   String(b.sellerId || b.seller?.id || ''),
          price:       b.price,
          message:     b.msg || '',
          condition:   b.cond || 'Good',
          delivery:    b.del || '',
          warranty:    b.warranty || '',
          status:      b.status || 'pending',
          created_at:  b.createdAt || new Date().toISOString(),
        })
      }
    }

    const { error } = await db.from('wantd_bids').upsert(allBids, { onConflict: 'id' })
    results.bids = error ? `error: ${error.message}` : `seeded ${allBids.length} bids`
  } catch (err) {
    results.bids = `exception: ${err.message}`
  }

  return NextResponse.json({ ok: true, results })
}
