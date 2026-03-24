import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabaseServer'

/**
 * POST /api/webhooks/razorpay
 *
 * Razorpay sends signed webhook events here.
 * No session auth — uses x-razorpay-signature HMAC verification instead.
 * The middleware explicitly bypasses /api/webhooks/* so cookies are untouched.
 *
 * Always returns 200 immediately — Razorpay retries on any non-200.
 *
 * Handled events:
 *   payment.captured → update payment_intent status to 'captured', set paid_at
 *   payment.failed   → update payment_intent status to 'failed'
 */

export async function POST(request) {
  try {
    const rawBody = await request.text()
    const signature = request.headers.get('x-razorpay-signature') || ''
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET

    // ── Signature verification ───────────────────────────────────────────────
    if (!secret || secret === 'REPLACE_ME') {
      // Webhook secret not configured — log and return 200 to avoid Razorpay retries
      console.warn('[webhook/razorpay] RAZORPAY_WEBHOOK_SECRET not set — skipping verification')
    } else {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex')

      if (expected !== signature) {
        console.error('[webhook/razorpay] Signature mismatch — rejecting event')
        // Still return 200 so Razorpay doesn't keep retrying bad payloads
        return NextResponse.json({ ok: false, error: 'Invalid signature' }, { status: 200 })
      }
    }

    let event
    try {
      event = JSON.parse(rawBody)
    } catch {
      console.error('[webhook/razorpay] Could not parse payload')
      return NextResponse.json({ ok: false }, { status: 200 })
    }

    const eventType = event?.event
    const payment   = event?.payload?.payment?.entity

    if (!eventType || !payment) {
      return NextResponse.json({ ok: true, note: 'No actionable payload' }, { status: 200 })
    }

    console.log(`[webhook/razorpay] Event: ${eventType}, order: ${payment.order_id}`)

    const db = supabaseAdmin()
    if (!db) {
      console.warn('[webhook/razorpay] Supabase not configured — event not persisted')
      return NextResponse.json({ ok: true, note: 'Supabase not configured' }, { status: 200 })
    }

    // ── payment.captured ─────────────────────────────────────────────────────
    if (eventType === 'payment.captured') {
      const { error } = await db
        .from('payment_intents')
        .update({
          status:              'captured',
          razorpay_payment_id: payment.id,
          paid_at:             new Date(payment.created_at * 1000).toISOString(),
          captured_at:         new Date().toISOString(),
        })
        .eq('razorpay_order_id', payment.order_id)

      if (error) {
        console.error('[webhook/razorpay] Failed to update intent to captured:', error.message)
      } else {
        console.log(`[webhook/razorpay] Intent captured for order ${payment.order_id}`)
      }
    }

    // ── payment.failed ───────────────────────────────────────────────────────
    if (eventType === 'payment.failed') {
      const { error } = await db
        .from('payment_intents')
        .update({
          status:     'failed',
          failed_at:  new Date().toISOString(),
          failure_reason: payment.error_description || payment.error_code || 'unknown',
        })
        .eq('razorpay_order_id', payment.order_id)

      if (error) {
        console.error('[webhook/razorpay] Failed to update intent to failed:', error.message)
      } else {
        console.log(`[webhook/razorpay] Intent failed for order ${payment.order_id}`)
      }
    }

    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (err) {
    console.error('[webhook/razorpay] Unexpected error:', err)
    // Always 200 — never let an exception cause Razorpay to retry indefinitely
    return NextResponse.json({ ok: false, error: 'Internal error' }, { status: 200 })
  }
}
