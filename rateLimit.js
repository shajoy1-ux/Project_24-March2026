/**
 * lib/rateLimit.js
 *
 * Rate limiting utility for API routes.
 *
 * Strategy:
 *   1. If UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are configured,
 *      uses @upstash/ratelimit backed by Upstash Redis (works on Vercel Edge).
 *   2. Otherwise falls back to a simple in-memory Map with sliding windows.
 *      This is per-instance (not shared across Vercel serverless workers) so
 *      limits are approximate, but it's still a meaningful deterrent.
 *
 * IMPORTANT: Both paths FAIL OPEN — if the limiter itself throws, the request
 * is allowed through.  We never want a limiter bug to block legitimate users.
 *
 * Usage in an API route:
 *
 *   import { rateLimit } from '@/lib/rateLimit'
 *
 *   const limiter = rateLimit({ max: 10, windowMs: 60 * 60 * 1000 }) // 10/hr
 *
 *   export async function POST(request) {
 *     const key = `route-name:${userId}`
 *     const { allowed, remaining } = await limiter.check(key)
 *     if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
 *     ...
 *   }
 */

// ── In-memory store ──────────────────────────────────────────────────────────

/** @type {Map<string, { count: number, resetAt: number }>} */
const memStore = new Map()

function memCheck(key, max, windowMs) {
  const now = Date.now()
  let entry = memStore.get(key)

  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs }
  }

  entry.count += 1
  memStore.set(key, entry)

  // Prune old entries every ~500 checks to avoid unbounded growth
  if (memStore.size > 5000) {
    for (const [k, v] of memStore) {
      if (now > v.resetAt) memStore.delete(k)
    }
  }

  const allowed   = entry.count <= max
  const remaining = Math.max(0, max - entry.count)
  return { allowed, remaining }
}

// ── Upstash path ─────────────────────────────────────────────────────────────

let upstashLimiterCache = null

async function getUpstashLimiter(max, windowMs) {
  if (upstashLimiterCache) return upstashLimiterCache

  const redisUrl   = process.env.UPSTASH_REDIS_REST_URL
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN

  if (!redisUrl || !redisToken || redisUrl.includes('REPLACE_ME')) return null

  try {
    const { Redis }      = await import('@upstash/redis')
    const { Ratelimit }  = await import('@upstash/ratelimit')

    const redis   = new Redis({ url: redisUrl, token: redisToken })
    const seconds = Math.ceil(windowMs / 1000)

    upstashLimiterCache = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(max, `${seconds} s`),
    })

    return upstashLimiterCache
  } catch {
    return null
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * rateLimit({ max, windowMs })
 *
 * @param {{ max: number, windowMs: number }} options
 * @returns {{ check: (key: string) => Promise<{ allowed: boolean, remaining: number }> }}
 */
export function rateLimit({ max, windowMs }) {
  return {
    async check(key) {
      try {
        const upstash = await getUpstashLimiter(max, windowMs)

        if (upstash) {
          const { success, remaining } = await upstash.limit(key)
          return { allowed: success, remaining: remaining ?? 0 }
        }

        // Fallback to in-memory
        return memCheck(key, max, windowMs)
      } catch {
        // Fail open — limiter error should never block a request
        return { allowed: true, remaining: max }
      }
    },
  }
}
