import { NextResponse } from 'next/server'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

/**
 * POST /api/payment/reveal-phone
 * Auth: required (buyer only)
 * Body: { reqId, sellerId }
 *
 * 1. Verifies payment_intent exists with status='paid' or 'captured'
 *    for this buyer + seller pair
 * 2. Fetches seller's whatsapp_phone via service role (bypasses RLS)
 * 3. Logs the reveal to phone_reveal_audit table
 * 4. Returns the phone number
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised' }, { status: 401 })
    }

    const { reqId, sellerId } = await request.json()
    if (!reqId || !sellerId) {
      return NextResponse.json({ ok: false, error: 'reqId and sellerId are required' }, { status: 400 })
    }

    const db = supabaseAdmin()
    if (!db) {
      return NextResponse.json({ ok: false, error: 'Database not configured' }, { status: 503 })
    }

    // ── Verify paid or captured payment_intent ───────────────────────────────
    const { data: intent, error: intentError } = await db
      .from('payment_intents')
      .select('id, status')
      .eq('req_id',    String(reqId))
      .eq('seller_id', String(sellerId))
      .eq('buyer_id',  user.id)
      .in('status', ['paid', 'captured'])
      .maybeSingle()

    if (intentError) {
      console.error('[reveal-phone] intent lookup error:', intentError.message)
      return NextResponse.json({ ok: false, error: 'Could not verify payment' }, { status: 500 })
    }

    if (!intent) {
      return NextResponse.json(
        { ok: false, error: 'No confirmed payment found for this seller and request' },
        { status: 402 }
      )
    }

    // ── Fetch seller phone (service role bypasses RLS) ───────────────────────
    const { data: sellerUser, error: userError } = await db
      .from('users')
      .select('whatsapp_phone, full_name')
      .eq('id', String(sellerId))
      .maybeSingle()

    if (userError) {
      console.error('[reveal-phone] user lookup error:', userError.message)
      return NextResponse.json({ ok: false, error: 'Could not fetch seller contact' }, { status: 500 })
    }

    if (!sellerUser?.whatsapp_phone) {
      return NextResponse.json({ ok: false, error: 'Seller contact not available' }, { status: 404 })
    }

    // ── Audit log ────────────────────────────────────────────────────────────
    const { error: auditError } = await db.from('phone_reveal_audit').insert({
      seller_id:  String(sellerId),
      buyer_id:   user.id,
      req_id:     String(reqId),
      intent_id:  intent.id,
      revealed_at: new Date().toISOString(),
    })

    if (auditError) {
      // Non-fatal — log but still return phone
      console.warn('[reveal-phone] audit insert failed:', auditError.message)
    }

    return NextResponse.json({
      ok:    true,
      phone: sellerUser.whatsapp_phone,
      name:  sellerUser.full_name || 'Seller',
    })
  } catch (err) {
    console.error('[reveal-phone] Unexpected error:', err)
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}
