import { NextResponse } from 'next/server'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'noreply@wantd.in'
const SITE_URL   = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.wantd.in'

/**
 * POST /api/admin/reject-seller
 * Auth: must be admin
 * Body (JSON or form): { applicationId, userId, email, fullName }
 *
 * 1. Verifies admin role
 * 2. Updates seller_applications.status = 'rejected'
 * 3. Sends rejection email via Resend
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

    if (!applicationId) {
      return NextResponse.json({ ok: false, error: 'applicationId required' }, { status: 400 })
    }

    const db = supabaseAdmin()
    if (!db) {
      return NextResponse.json({ ok: false, error: 'Database not configured' }, { status: 503 })
    }

    const { error: appError } = await db
      .from('seller_applications')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString(), reviewed_by: user.id })
      .eq('id', applicationId)

    if (appError) {
      console.error('[admin/reject-seller] update error:', appError.message)
      return NextResponse.json({ ok: false, error: appError.message }, { status: 500 })
    }

    if (email) {
      await sendEmail({
        to: email,
        subject: 'Update on your wantd.in seller application',
        html: rejectionEmailHtml(fullName || 'Applicant'),
      })
    }

    if (!contentType.includes('application/json')) {
      return Response.redirect(new URL('/admin/applications', SITE_URL), 303)
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[admin/reject-seller] Unexpected error:', err)
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}

async function sendEmail({ to, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey || apiKey === 'REPLACE_ME') {
    console.log('[admin/reject-seller] Resend not configured — email skipped for', to)
    return
  }

  const res = await fetch('https://api.resend.com/emails', {
    method:  'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `wantd.in <${FROM_EMAIL}>`, to: [to], subject, html }),
  })

  if (!res.ok) console.error('[admin/reject-seller] Resend error:', await res.text())
}

function rejectionEmailHtml(name) {
  return `
<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#0c0c0e;font-family:-apple-system,sans-serif;">
<div style="max-width:520px;margin:0 auto;padding:40px 24px;">
  <div style="text-align:center;margin-bottom:32px;">
    <span style="font-size:28px;font-weight:900;color:#fff;"><span style="color:#ff5500;">wantd</span>.in</span>
  </div>
  <div style="background:#1a1a1c;border:1px solid #272729;border-radius:16px;padding:32px;">
    <h1 style="color:#fff;font-size:22px;font-weight:900;margin:0 0 12px;">Application Update, ${name}</h1>
    <p style="color:#a1a1a3;font-size:15px;line-height:1.7;margin:0 0 20px;">
      Thank you for applying to become a verified seller on wantd.in.
      After reviewing your application, we are unable to approve it at this time.
    </p>
    <p style="color:#a1a1a3;font-size:15px;line-height:1.7;margin:0 0 28px;">
      You're welcome to reapply in 30 days with updated documentation.
      If you have questions, please contact us at
      <a href="mailto:support@wantd.in" style="color:#ff5500;">support@wantd.in</a>.
    </p>
  </div>
  <p style="color:#555;font-size:12px;text-align:center;margin-top:24px;">
    <a href="${SITE_URL}" style="color:#ff5500;text-decoration:none;">wantd.in</a> · Bangalore, India
  </p>
</div>
</body></html>`
}
