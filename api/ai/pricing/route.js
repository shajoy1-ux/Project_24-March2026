import { NextResponse } from 'next/server'
import { getUser } from '@/lib/supabaseServer'
import { rateLimit } from '@/lib/rateLimit'

const limiter = rateLimit({ max: 20, windowMs: 60 * 60 * 1000 })

/**
 * POST /api/ai/pricing
 * Auth: required
 * Rate limit: 20 calls per user per hour
 * Body: { title, category, budget, condition }
 * Returns: { ok, isLow, marketMin, marketMax, message }
 */
export async function POST(request) {
  try {
    const user = await getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorised' }, { status: 401 })
    }

    const { allowed } = await limiter.check(`ai-pricing:${user.id}`)
    if (!allowed) {
      return NextResponse.json({ ok: false, error: 'Too many requests — try again later' }, { status: 429 })
    }

    const body = await request.json()
    const { title = '', category = '', budget, condition = 'Any' } = body

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey || apiKey === 'REPLACE_ME' || !budget || !title.trim()) {
      return NextResponse.json({ ok: false })
    }

    const budgetNum = parseInt(budget)
    if (isNaN(budgetNum) || budgetNum <= 0) {
      return NextResponse.json({ ok: false })
    }

    const prompt = `You are a pricing expert for used/refurbished electronics in Bangalore, India (2024-2025 market prices).

Item: ${title}
Category: ${category}
Condition preference: ${condition}
Buyer's budget: ₹${budgetNum.toLocaleString('en-IN')}

Assess: Is this budget realistic for the Bangalore resale market?

Return ONLY a JSON object (no markdown, no explanation):
{
  "isLow": boolean,
  "marketMin": number,
  "marketMax": number,
  "message": "string under 80 chars, only populated if isLow is true"
}

Rules:
- isLow = true only if the budget is more than 15% below the typical minimum resale price
- marketMin/Max should be realistic Bangalore market prices in INR (integers, no commas)
- message should be helpful, e.g. "Typical range is ₹70K–90K; you may get fewer offers at this budget"
- If you're unsure about the item, set isLow to false`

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
      console.error('[ai/pricing] Anthropic API returned', response.status)
      return NextResponse.json({ ok: false })
    }

    const data    = await response.json()
    const rawText = data.content?.[0]?.text || '{}'

    let result = {}
    try {
      const clean = rawText.replace(/```json\n?|```/g, '').trim()
      result = JSON.parse(clean)
    } catch {
      return NextResponse.json({ ok: false })
    }

    const { isLow, marketMin, marketMax, message } = result

    return NextResponse.json({
      ok:        true,
      isLow:     Boolean(isLow),
      marketMin: parseInt(marketMin) || null,
      marketMax: parseInt(marketMax) || null,
      message:   typeof message === 'string' ? message.slice(0, 120) : '',
    })
  } catch (err) {
    console.error('[ai/pricing] Unexpected error:', err)
    return NextResponse.json({ ok: false })
  }
}
