import { NextResponse } from 'next/server'
import { getUser, supabaseAdmin } from '@/lib/supabaseServer'
import { rateLimit } from '@/lib/rateLimit'

const limiter = rateLimit({ max: 5, windowMs: 60 * 60 * 1000 })

/**
 * POST /api/ai/seller-match
 * Auth: required
 * Rate limit: 5 calls per user per hour
 * Body: { reqId, title, category, area, budget, condition }
 *
 * Sellers are fetched SERVER-SIDE from public.users WHERE seller_verified=true.
 * The client payload `sellers` is IGNORED for security — we never trust
 * client-supplied seller lists.
 *
 * Returns: { ok, matches: Array<{ sellerId, score }> }
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised', matches: [] }, { status: 401 })
    }

    const { allowed } = await limiter.check(`seller-match:${user.id}`)
    if (!allowed) {
      return NextResponse.json(
        { ok: false, error: 'Too many requests — try again later', matches: [] },
        { status: 429 }
      )
    }

    const body = await request.json()
    // Destructure but intentionally drop `sellers` — we fetch server-side below
    const { reqId, title = '', category = '', area = '', budget, condition = 'Any' } = body

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey || apiKey === 'REPLACE_ME' || !title.trim()) {
      return NextResponse.json({ ok: false, matches: [] })
    }

    // ── Fetch verified sellers from DB (not trusting client payload) ─────────
    const db = supabaseAdmin()
    let sellers = []

    if (db) {
      const { data, error } = await db
        .from('users')
        .select('id, full_name, area, rating, completed_sales, response_time, categories')
        .eq('seller_verified', true)
        .limit(30)

      if (error) {
        console.warn('[ai/seller-match] Could not fetch sellers from DB:', error.message)
      } else {
        sellers = (data || []).map((s) => ({
          id:           s.id,
          name:         s.full_name || 'Seller',
          area:         s.area || 'Bangalore',
          rating:       s.rating || 4.0,
          sales:        s.completed_sales || 0,
          responseTime: s.response_time || '2-4 hours',
          categories:   s.categories || [],
        }))
      }
    }

    if (!sellers.length) {
      // Graceful degradation: no sellers in DB yet (dev / seed not run)
      return NextResponse.json({ ok: false, matches: [], note: 'No verified sellers found' })
    }

    const sellerList = sellers
      .map((s, i) => `${i + 1}. ID:${s.id} "${s.name}" (area: ${s.area}, rating: ${s.rating}/5, completed_sales: ${s.sales}, response: ${s.responseTime})`)
      .join('\n')

    const prompt = `You are a matching engine for wantd.in, an electronics marketplace in Bangalore, India.

BUYER REQUEST:
- Title: ${title}
- Category: ${category}
- Buyer's area: ${area}
- Budget: ₹${Number(budget || 0).toLocaleString('en-IN')}
- Condition: ${condition}

AVAILABLE SELLERS:
${sellerList}

Score each seller from 0 to 100 for likelihood of winning this deal based on:
- Area proximity to buyer (higher = closer)
- Seller rating and number of completed sales
- Category match (e.g. phones seller for a phone request)
- Response time (faster = better)

Return ONLY a JSON array, no markdown, no explanation:
[{"sellerId": "<id>", "score": <0-100>}, ...]

Include ALL sellers in the array.`

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method:  'POST',
      headers: {
        'x-api-key':         apiKey,
        'anthropic-version': '2023-06-01',
        'content-type':      'application/json',
      },
      body: JSON.stringify({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 512,
        messages:   [{ role: 'user', content: prompt }],
      }),
    })

    if (!response.ok) {
      console.error('[ai/seller-match] Anthropic API returned', response.status)
      return NextResponse.json({ ok: false, matches: [] })
    }

    const data    = await response.json()
    const rawText = data.content?.[0]?.text || '[]'

    let matches = []
    try {
      const clean = rawText.replace(/```json\n?|```/g, '').trim()
      const parsed = JSON.parse(clean)
      if (Array.isArray(parsed)) {
        matches = parsed
          .filter((m) => m && typeof m.sellerId !== 'undefined' && typeof m.score === 'number')
          .map((m) => ({
            sellerId: String(m.sellerId),
            score:    Math.round(Math.min(100, Math.max(0, m.score))),
          }))
      }
    } catch {
      matches = []
    }

    // Persist scores to Supabase (best-effort)
    if (matches.length && reqId && db) {
      const rows = matches.map((m) => ({
        req_id:     String(reqId),
        seller_id:  String(m.sellerId),
        score:      m.score,
        created_at: new Date().toISOString(),
      }))
      db.from('seller_match_scores')
        .insert(rows)
        .then(({ error }) => {
          if (error) console.warn('[ai/seller-match] Supabase insert skipped:', error.message)
        })
    }

    return NextResponse.json({ ok: true, matches })
  } catch (err) {
    console.error('[ai/seller-match] Unexpected error:', err)
    return NextResponse.json({ ok: false, matches: [] })
  }
}
