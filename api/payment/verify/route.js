import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

/**
 * POST /api/payment/verify
 * Auth: required
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature, intentId? }
 *
 * 1. Verifies Razorpay HMAC signature
 * 2. Updates the payment_intent row to 'paid' status
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, intentId } = await request.json()

    const keySecret = process.env.RAZORPAY_KEY_SECRET
    if (!keySecret || keySecret.includes('REPLACE_ME')) {
      if (process.env.NODE_ENV !== 'production') {
        // Update payment_intent to paid even in mock mode
        await updateIntentToPaid({ intentId, razorpay_order_id, razorpay_payment_id, userId: user.id })
        return NextResponse.json({ verified: true, mock: true })
      }
      return NextResponse.json({ error: 'Payment system not configured' }, { status: 503 })
    }

    // ── Verify HMAC signature ────────────────────────────────────────────────
    const body     = `${razorpay_order_id}|${razorpay_payment_id}`
    const expected = crypto.createHmac('sha256', keySecret).update(body).digest('hex')

    if (expected !== razorpay_signature) {
      return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 })
    }

    // ── Update payment_intent to 'paid' ──────────────────────────────────────
    await updateIntentToPaid({ intentId, razorpay_order_id, razorpay_payment_id, userId: user.id })

    return NextResponse.json({ verified: true, paymentId: razorpay_payment_id })
  } catch (err) {
    console.error('[payment/verify]', err)
    return NextResponse.json({ error: 'Verification error' }, { status: 500 })
  }
}

async function updateIntentToPaid({ intentId, razorpay_order_id, razorpay_payment_id, userId }) {
  const db = supabaseAdmin()
  if (!db) return

  // If we have the intentId from create-order, update by PK; otherwise find by order ID
  const query = intentId
    ? db.from('payment_intents').update({
        status:               'paid',
        razorpay_payment_id:  razorpay_payment_id,
        paid_at:              new Date().toISOString(),
      }).eq('id', intentId).eq('buyer_id', userId)
    : db.from('payment_intents').update({
        status:               'paid',
        razorpay_payment_id:  razorpay_payment_id,
        paid_at:              new Date().toISOString(),
      }).eq('razorpay_order_id', razorpay_order_id).eq('buyer_id', userId)

  const { error } = await query
  if (error) {
    console.error('[payment/verify] Could not update intent to paid:', error.message)
  }
}
