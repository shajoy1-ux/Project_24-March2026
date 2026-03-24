import { NextResponse } from 'next/server'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'

/**
 * POST /api/user/update-phone
 * Auth: required
 * Body: { whatsappPhone }
 *
 * Stores the seller's WhatsApp number server-side.
 * Called from SellerApplyClient on form submit.
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised' }, { status: 401 })
    }

    const { whatsappPhone } = await request.json()

    if (!whatsappPhone || whatsappPhone.replace(/\D/g, '').length < 10) {
      return NextResponse.json({ ok: false, error: 'Invalid phone number' }, { status: 400 })
    }

    // Normalise: strip everything except digits, ensure 10-digit local or 12-digit with country code
    const digits = whatsappPhone.replace(/\D/g, '')
    const normalised = digits.length === 10 ? `+91${digits}` : `+${digits}`

    const db = supabaseAdmin()
    if (!db) {
      console.log('[user/update-phone] Supabase not configured — phone not stored')
      return NextResponse.json({ ok: true, note: 'Supabase not configured' })
    }

    const { error } = await db
      .from('users')
      .update({ whatsapp_phone: normalised })
      .eq('id', user.id)

    if (error) {
      console.error('[user/update-phone] update error:', error.message)
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[user/update-phone] Unexpected error:', err)
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}
