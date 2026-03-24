import { NextResponse } from 'next/server'
import { redirect } from 'next/navigation'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'noreply@wantd.in'
const SITE_URL   = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.wantd.in'

/**
 * POST /api/admin/approve-seller
 * Auth: must be admin
 * Body (JSON or form): { applicationId, userId, email, fullName }
 *
 * 1. Verifies admin role
 * 2. Updates seller_applications.status = 'approved'
 * 3. Updates public.users.seller_verified = true
 * 4. Sends approval email via Resend
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised' }, { status: 401 })
    }

    const role = user.app_metadata?.role || user.user_metadata?.role
    if (role !== 'admin') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 })
    }

    // Support both JSON and native form POST
    let applicationId, userId, email, fullName
    const contentType = request.headers.get('content-type') || ''

    if (contentType.includes('application/json')) {
      const body = await request.json()
      ;({ applicationId, userId, email, fullName } = body)
    } else {
      const form = await request.formData()
      applicationId = form.get('applicationId')
      userId        = form.get('userId')
      email         = form.get('email')
      fullName      = form.get('fullName')
    }

    if (!applicationId || !userId) {
      return NextResponse.json({ ok: false, error: 'applicationId and userId required' }, { status: 400 })
    }

    const db = supabaseAdmin()
    if (!db) {
      return NextResponse.json({ ok: false, error: 'Database not configured' }, { status: 503 })
    }

    // Update application status
    const { error: appError } = await db
      .from('seller_applications')
      .update({ status: 'approved', reviewed_at: new Date().toISOString(), reviewed_by: user.id })
      .eq('id', applicationId)

    if (appError) {
      console.error('[admin/approve-seller] app update error:', appError.message)
      return NextResponse.json({ ok: false, error: appError.message }, { status: 500 })
    }

    // Mark user as seller_verified
    const { error: userError } = await db
      .from('users')
      .update({ seller_verified: true })
      .eq('id', userId)

    if (userError) {
      console.error('[admin/approve-seller] user update error:', userError.message)
      // Non-fatal — application is approved even if user update fails
    }

    // Send approval email
    if (email) {
      await sendEmail({
        to: email,
        subject: '🎉 Your wantd.in seller application has been approved!',
        html: approvalEmailHtml(fullName || 'Seller'),
      })
    }

    // Redirect back to admin applications on success (form POST)
    if (!contentType.includes('application/json')) {
      return Response.redirect(new URL('/admin/applications', SITE_URL), 303)
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[admin/approve-seller] Unexpected error:', err)
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}

async function sendEmail({ to, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey || apiKey === 'REPLACE_ME') {
    console.log('[admin/approve-seller] Resend not configured — email skipped for', to)
    return
  }

  const res = await fetch('https://api.resend.com/emails', {
    method:  'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `wantd.in <${FROM_EMAIL}>`, to: [to], subject, html }),
  })

  if (!res.ok) console.error('[admin/approve-seller] Resend error:', await res.text())
}

function approvalEmailHtml(name) {
  return `
<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#0c0c0e;font-family:-apple-system,sans-serif;">
<div style="max-width:520px;margin:0 auto;padding:40px 24px;">
  <div style="text-align:center;margin-bottom:32px;">
    <span style="font-size:28px;font-weight:900;color:#fff;"><span style="color:#ff5500;">wantd</span>.in</span>
  </div>
  <div style="background:#1a1a1c;border:1px solid #272729;border-radius:16px;padding:32px;text-align:center;">
    <div style="font-size:52px;margin-bottom:16px;">🎉</div>
    <h1 style="color:#fff;font-size:24px;font-weight:900;margin:0 0 12px;">You're approved, ${name}!</h1>
    <p style="color:#a1a1a3;font-size:15px;line-height:1.7;margin:0 0 28px;">
      Your seller application has been approved. You can now receive buyer requests
      and submit offers on wantd.in.
    </p>
    <a href="${SITE_URL}/dashboard/seller"
       style="display:inline-block;background:#ff5500;color:#fff;padding:14px 32px;border-radius:10px;font-weight:700;font-size:15px;text-decoration:none;">
      Go to Seller Dashboard →
    </a>
  </div>
  <p style="color:#555;font-size:12px;text-align:center;margin-top:24px;">
    <a href="${SITE_URL}" style="color:#ff5500;text-decoration:none;">wantd.in</a> · Bangalore, India
  </p>
</div>
</body></html>`
}
