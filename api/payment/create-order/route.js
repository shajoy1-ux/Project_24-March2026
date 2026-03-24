import { NextResponse } from 'next/server'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

/**
 * POST /api/payment/create-order
 * Auth: required
 * Body: { reqId, sellerId, amount? }
 *
 * 1. Creates a Razorpay order
 * 2. Stores a pending payment_intent row in Supabase
 * Returns: { orderId, amount, currency, intentId }
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const { reqId, sellerId, amount = 500 } = await request.json()
    if (!reqId || !sellerId) {
      return NextResponse.json({ error: 'reqId and sellerId are required' }, { status: 400 })
    }

    const keyId     = process.env.RAZORPAY_KEY_ID
    const keySecret = process.env.RAZORPAY_KEY_SECRET

    let orderId, orderAmount, orderCurrency

    if (!keyId || !keySecret || keyId.includes('REPLACE_ME')) {
      if (process.env.NODE_ENV !== 'production') {
        orderId       = `order_mock_${Date.now()}`
        orderAmount   = amount * 100
        orderCurrency = 'INR'
      } else {
        return NextResponse.json({ error: 'Payment system not configured' }, { status: 503 })
      }
    } else {
      const Razorpay = (await import('razorpay')).default
      const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret })
      const order = await razorpay.orders.create({
        amount:   amount * 100,
        currency: 'INR',
        receipt:  `wantd_${reqId}_${Date.now()}`,
        notes:    { reqId: String(reqId), sellerId: String(sellerId), platform: 'wantd.in' },
      })
      orderId       = order.id
      orderAmount   = order.amount
      orderCurrency = order.currency
    }

    // ── Store pending payment_intent in Supabase ────────────────────────────
    const db = supabaseAdmin()
    let intentId = null

    if (db) {
      const { data, error } = await db
        .from('payment_intents')
        .insert({
          buyer_id:          user.id,
          req_id:            String(reqId),
          seller_id:         String(sellerId),
          razorpay_order_id: orderId,
          amount_paise:      orderAmount,
          currency:          orderCurrency,
          status:            'pending',
          created_at:        new Date().toISOString(),
        })
        .select('id')
        .single()

      if (error) {
        console.error('[payment/create-order] Could not store intent:', error.message)
        // Non-fatal — return order anyway so checkout can proceed
      } else {
        intentId = data?.id
      }
    }

    return NextResponse.json({ orderId, amount: orderAmount, currency: orderCurrency, intentId })
  } catch (err) {
    console.error('[payment/create-order]', err)
    return NextResponse.json({ error: 'Failed to create payment order' }, { status: 500 })
  }
}
