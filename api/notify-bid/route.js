import { NextResponse } from 'next/server'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'noreply@wantd.in'
const SITE_URL   = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.wantd.in'

/**
 * POST /api/notify-bid
 * Auth: required — calling user must be a verified seller on the given reqId
 * Body: { buyerEmail, buyerName, sellerName, reqTitle, offerPrice, reqId }
 *
 * Security: we verify server-side that user.id exists as a bid seller on reqId
 * so a buyer can't spoof notifications for requests they didn't win.
 */
export async function POST(request) {
  try {
    // ── Auth ────────────────────────────────────────────────────────────────
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised' }, { status: 401 })
    }

    const body = await request.json()
    const { buyerEmail, buyerName, sellerName, reqTitle, offerPrice, reqId } = body

    if (!buyerEmail || !reqId) {
      return NextResponse.json({ ok: false, error: 'buyerEmail and reqId are required' }, { status: 400 })
    }

    // ── Verify that calling user is actually a seller on this request ────────
    const db = supabaseAdmin()
    if (db) {
      const { data: bid, error } = await db
        .from('wantd_bids')
        .select('id')
        .eq('request_id', String(reqId))
        .eq('seller_id', user.id)
        .maybeSingle()

      if (error) {
        console.warn('[notify-bid] Could not verify seller ownership:', error.message)
        // Fail open if we can't reach DB — log and continue
      } else if (!bid) {
        return NextResponse.json(
          { ok: false, error: 'Forbidden — you have no bid on this request' },
          { status: 403 }
        )
      }
    }

    // ── Send email ───────────────────────────────────────────────────────────
    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey || apiKey === 'REPLACE_ME') {
      console.log('[notify-bid] Resend not configured. Email not sent to:', buyerEmail)
      return NextResponse.json({ ok: true, note: 'Resend not configured — email skipped' })
    }

    const savingsStr = offerPrice
      ? `₹${Number(offerPrice).toLocaleString('en-IN')}`
      : 'a competitive price'

    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
      <body style="margin:0;padding:0;background:#0c0c0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
        <div style="max-width:520px;margin:0 auto;padding:40px 24px;">
          <div style="text-align:center;margin-bottom:32px;">
            <span style="font-size:28px;font-weight:900;color:#fff;">
              <span style="color:#ff5500;">wantd</span>.in
            </span>
          </div>
          <div style="background:#1a1a1c;border:1px solid #272729;border-radius:16px;padding:32px;">
            <div style="font-size:40px;text-align:center;margin-bottom:16px;">🎯</div>
            <h1 style="color:#fff;font-size:22px;font-weight:800;margin:0 0 8px;text-align:center;">
              New offer on your request!
            </h1>
            <p style="color:#a1a1a3;font-size:14px;text-align:center;margin:0 0 28px;">
              A verified seller wants to help you
            </p>
            <div style="background:#0c0c0e;border-radius:12px;padding:16px 20px;margin-bottom:24px;">
              <div style="margin-bottom:10px;">
                <span style="font-size:11px;color:#a1a1a3;text-transform:uppercase;letter-spacing:.06em;">Your request</span>
                <div style="color:#fff;font-weight:700;font-size:15px;margin-top:4px;">${reqTitle || 'Your want'}</div>
              </div>
              <div style="display:flex;gap:24px;flex-wrap:wrap;">
                <div>
                  <span style="font-size:11px;color:#a1a1a3;text-transform:uppercase;letter-spacing:.06em;">Seller</span>
                  <div style="color:#fff;font-weight:600;font-size:14px;margin-top:4px;">${sellerName || 'Verified Seller'}</div>
                </div>
                <div>
                  <span style="font-size:11px;color:#a1a1a3;text-transform:uppercase;letter-spacing:.06em;">Offer price</span>
                  <div style="color:#22c55e;font-weight:800;font-size:20px;margin-top:4px;">${savingsStr}</div>
                </div>
              </div>
            </div>
            <a href="${SITE_URL}/want/${reqId}"
               style="display:block;background:#ff5500;color:#fff;text-align:center;padding:14px;border-radius:10px;font-weight:700;font-size:15px;text-decoration:none;">
              View Offer &amp; Compare Bids →
            </a>
          </div>
          <p style="color:#555;font-size:12px;text-align:center;margin-top:24px;">
            You're receiving this because you posted a request on wantd.in.<br>
            <a href="${SITE_URL}" style="color:#ff5500;text-decoration:none;">wantd.in</a>
            · Bangalore, India
          </p>
        </div>
      </body>
      </html>
    `

    const res = await fetch('https://api.resend.com/emails', {
      method:  'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({
        from:    `wantd.in <${FROM_EMAIL}>`,
        to:      [buyerEmail],
        subject: `New offer: ${sellerName || 'A seller'} bid ${savingsStr} on "${(reqTitle || '').slice(0, 40)}"`,
        html,
      }),
    })

    if (!res.ok) {
      const errText = await res.text()
      console.error('[notify-bid] Resend error:', errText)
      return NextResponse.json({ ok: false, error: errText }, { status: 500 })
    }

    const result = await res.json()
    return NextResponse.json({ ok: true, id: result.id })
  } catch (err) {
    console.error('[notify-bid] Unexpected error:', err)
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}
