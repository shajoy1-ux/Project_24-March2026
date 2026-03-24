/**
 * middleware.js
 *
 * Refreshes the Supabase auth session on every request so the server-side
 * `getUser()` helper always has a valid JWT.
 *
 * Exempt paths (no session refresh needed / must not be modified):
 *   - /api/webhooks/*  — Razorpay webhook uses HMAC verification instead
 *   - /api/seed        — dev-only, no auth needed
 *   - Next.js internals (_next/static, _next/image, favicon.ico)
 *
 * IMPORTANT: This file must use only Edge-compatible APIs.
 * Do NOT import node: modules here.
 */
import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'

const SUPABASE_URL  = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// Paths that must bypass the middleware entirely
const BYPASS_PREFIXES = [
  '/api/webhooks/',   // Razorpay — uses its own HMAC auth
  '/_next/',
  '/favicon',
]

export async function middleware(request) {
  const { pathname } = request.nextUrl

  // Bypass early for webhooks and Next.js internals
  if (BYPASS_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next()
  }

  // If Supabase is not configured, pass through (dev / CI without env vars)
  if (!SUPABASE_URL || !SUPABASE_ANON || SUPABASE_URL.includes('YOUR_PROJECT')) {
    return NextResponse.next()
  }

  let response = NextResponse.next({
    request: { headers: request.headers },
  })

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON, {
    cookies: {
      getAll()          { return request.cookies.getAll() },
      setAll(cookiesToSet) {
        // Write updated cookies onto both the forwarded request and the response
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        )
        response = NextResponse.next({
          request: { headers: request.headers },
        })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
      },
    },
  })

  // This refreshes the session (rotates the JWT if it's expiring soon).
  // We intentionally do NOT redirect unauthenticated users here — that is
  // handled inside each page / route that requires auth.
  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: [
    /*
     * Match all paths EXCEPT:
     *   - _next/static (static assets)
     *   - _next/image  (Next.js image optimiser)
     *   - favicon.ico  (browser requests this automatically)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
