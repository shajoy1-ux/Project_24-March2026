import { NextResponse } from 'next/server'
import { getUser } from '@/lib/supabaseServer'
import { rateLimit } from '@/lib/rateLimit'

const limiter = rateLimit({ max: 10, windowMs: 60 * 60 * 1000 })

/**
 * POST /api/ai/optimize-request
 * Auth: required
 * Rate limit: 10 calls per user per hour
 * Body: { description, title, category }
 * Returns: { ok, suggestions: string[] }
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised' }, { status: 401 })
    }

    const { allowed } = await limiter.check(`optimize-request:${user.id}`)
    if (!allowed) {
      return NextResponse.json(
        { ok: false, error: 'Too many requests — try again later', suggestions: [] },
        { status: 429 }
      )
    }

    const body = await request.json()
    const { description = '', title = '', category = '' } = body

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey || apiKey === 'REPLACE_ME' || !description.trim()) {
      return NextResponse.json({ ok: false, suggestions: [] })
    }

    const prompt = `You are helping buyers on wantd.in (India's reverse electronics marketplace in Bangalore) write better purchase requests so sellers can give accurate quotes.

Request details:
- Category: ${category}
- Title: ${title}
- Description: "${description}"

Task: Identify missing specifics that would help sellers quote accurately.
Return ONLY a JSON array of 2-3 short suggestion strings (each under 70 chars).
If the description already covers model number, condition, storage/specs, and colour, return [].

Examples of good suggestions:
- "Specify storage: 128GB, 256GB or 512GB?"
- "State preferred colour (Midnight, Starlight, etc.)"
- "Mention if original box / accessories are needed"
- "Add battery health requirement (e.g. > 85%)"

Return only the JSON array, no explanation.`

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method:  'POST',
      headers: {
        'x-api-key':         apiKey,
        'anthropic-version': '2023-06-01',
        'content-type':      'application/json',
      },
      body: JSON.stringify({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 256,
        messages:   [{ role: 'user', content: prompt }],
      }),
    })

    if (!response.ok) {
      console.error('[ai/optimize-request] Anthropic API returned', response.status)
      return NextResponse.json({ ok: false, suggestions: [] })
    }

    const data = await response.json()
    const text = data.content?.[0]?.text || '[]'

    let suggestions = []
    try {
      const clean = text.replace(/```json\n?|```/g, '').trim()
      const parsed = JSON.parse(clean)
      if (Array.isArray(parsed)) {
        suggestions = parsed.filter((s) => typeof s === 'string').slice(0, 3)
      }
    } catch {
      suggestions = []
    }

    return NextResponse.json({ ok: true, suggestions })
  } catch (err) {
    console.error('[ai/optimize-request] Unexpected error:', err)
    return NextResponse.json({ ok: false, suggestions: [] })
  }
}
