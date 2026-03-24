import { NextResponse } from 'next/server'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

/**
 * POST /api/deals
 * Auth: required — buyerId is set from the authenticated user, never from client body
 * Body: { reqId, sellerId, winningPrice, closedReason, stars?, review? }
 * Writes one row to the `deals` table.
 */
export async function POST(request) {
  try {
    // ── Auth ────────────────────────────────────────────────────────────────
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised' }, { status: 401 })
    }

    const body = await request.json()
    const { reqId, sellerId, winningPrice, closedReason, stars, review } = body

    if (!reqId) {
      return NextResponse.json({ ok: false, error: 'reqId is required' }, { status: 400 })
    }

    const db = supabaseAdmin()
    if (!db) {
      console.log('[deals] Supabase not configured. Deal not written:', { reqId, sellerId, winningPrice })
      return NextResponse.json({ ok: true, note: 'Supabase not configured — deal logged to console only' })
    }

    const { error } = await db.from('deals').insert({
      req_id:        String(reqId),
      seller_id:     sellerId   || null,
      buyer_id:      user.id,               // ← always from auth, never client body
      winning_price: winningPrice ? parseInt(winningPrice) : null,
      closed_reason: closedReason || 'other',
      stars:         stars  ? parseInt(stars)  : null,
      review:        review ? String(review).slice(0, 500) : null,
      created_at:    new Date().toISOString(),
    })

    if (error) {
      console.error('[deals] Supabase insert error:', error)
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[deals] Unexpected error:', err)
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}
