# DECISIONS.md — Architecture Decisions & Ambiguity Resolutions

Every place the existing code was ambiguous or where a genuine choice was made.

---

## Auth & Session

### D-01: @supabase/ssr chosen over @supabase/auth-helpers-nextjs

The brief says "use @supabase/ssr for server components and API routes". The older `@supabase/auth-helpers-nextjs` package is deprecated. `@supabase/ssr` is the current official package that works with Next.js 14 App Router and cookie-based session management.

### D-02: getUser() uses supabase.auth.getUser() not getSession()

`getSession()` returns the session from the JWT in the cookie without re-validating it with the server. `getUser()` makes a network call to Supabase auth to verify the token is still valid. We use `getUser()` everywhere that decisions are made (auth checks, data writes) because it is the only tamper-proof source of truth.

### D-03: Middleware refreshes sessions but does not enforce auth

The middleware runs on every request and calls `auth.getUser()` to refresh the JWT if it is expiring. It does NOT redirect unauthenticated users — individual pages and API routes handle that. Centralising redirects in middleware causes race conditions on client navigations.

### D-04: Admin role stored in app_metadata, not a custom DB column

Supabase's `auth.users.app_metadata` is only writable by the service role key — it cannot be modified by the user themselves. This makes it tamper-proof for role assignment. The alternative (a `role` column in `public.users`) would require extra RLS policies and could be spoofed if RLS has any gap.

---

## Rate Limiting

### D-05: Two-tier rate limiter (Upstash → in-memory Map fallback)

Vercel serverless functions are stateless — each invocation may run on a different instance, so a plain in-memory Map cannot enforce limits globally. Upstash Redis is the correct distributed solution. However, the brief requires the app to work without Upstash configured (development, open-source contributors). The fallback in-memory limiter is per-instance and approximate but still meaningfully deters abuse in production where Upstash should be configured.

### D-06: Rate limits fail open

If either the Upstash call or the in-memory limiter throws an exception, the request is allowed through. A bug in the limiter must never block legitimate users. The limiter is a deterrent, not a hard enforcement gate.

---

## Seller Match (seller-match route)

### D-07: Client-supplied sellers payload is ignored

The original code passed `sellers` from the AppProvider context (which came from `lib/data.js` `SELLERS` array) to the API and trusted it. This is a security flaw — a malicious client could submit fake seller data to manipulate matching scores. The fixed route fetches `seller_verified=true` users directly from the database server-side and ignores any `sellers` field in the request body.

### D-08: Graceful degradation when no verified sellers in DB

If the database has no verified sellers (e.g. fresh install before seeding), the route returns `{ ok: false, matches: [], note: 'No verified sellers found' }` instead of calling Claude with an empty list. This avoids wasting API credits on empty inputs.

---

## Payment Flow

### D-09: payment_intent row created at order creation, not at verification

The intent row is created in `create-order` (with status `pending`) rather than waiting for `verify`. This means there is a DB record for every order attempt, which is useful for debugging abandoned checkouts. The `verify` route then updates the row to `paid`. The webhook independently updates it to `captured` — the authoritative signal that money has moved.

### D-10: intentId passed from create-order to verify via client

After `create-order` returns `intentId`, the client passes it back to `verify`. This allows `verify` to update the intent by primary key (fast, exact) rather than doing a secondary lookup by `razorpay_order_id`. If `intentId` is missing (e.g. Supabase was down during create-order), verify falls back to looking up by `razorpay_order_id`.

### D-11: Razorpay webhook always returns 200

Even on signature mismatch or JSON parse failure, the webhook returns HTTP 200 with `{ ok: false }` in the body. Razorpay retries any non-200 response for 24 hours. Returning 400/500 for bad payloads would cause Razorpay to retry indefinitely — correct behaviour is to acknowledge receipt and discard invalid payloads.

---

## Phone Reveal

### D-12: whatsapp_phone is never exposed via RLS to other users

RLS on `public.users` only returns `whatsapp_phone` when `auth.uid() = id`. The `reveal-phone` API route uses the service-role client (bypasses RLS) to fetch the field, but only after verifying a confirmed payment. This means the phone is never accessible directly from the client, even for authenticated users.

### D-13: Phone reveal is logged to an audit table

Every successful phone reveal is written to `phone_reveal_audit`. This serves two purposes: (1) dispute resolution if a seller claims their number was shared without payment, and (2) rate limiting / abuse detection in future.

### D-14: update-phone normalises to E.164 format

The seller's WhatsApp number is normalised to `+91XXXXXXXXXX` (E.164) at the time of storage. This ensures the WhatsApp deep link (`https://wa.me/91XXXXXXXXXX`) works correctly regardless of how the seller typed their number (with/without country code, spaces, dashes).

---

## SellerApplyClient update-phone call

### D-15: update-phone failure is non-fatal

The `update-phone` fetch is wrapped in `.catch(() => {})`. If the call fails (e.g. user lost connection), the seller application still proceeds. Admins can manually verify and update the phone during review. The whatsapp_phone field is also collected in the `seller_applications` table for reference.

---

## Admin Panel

### D-16: Admin forms use native HTML form POST, not fetch

The approve/reject buttons in `app/admin/applications/page.jsx` use native `<form action="..." method="POST">`. This avoids needing a client component just for the button click, keeps the page a pure Server Component, and works without JavaScript. The API routes handle both `application/json` and `multipart/form-data` content types.

### D-17: Admin panel uses redirect, not 404

Unauthenticated or non-admin users accessing `/admin/*` are redirected to `/`, not shown a 404 or 403. This avoids leaking information about whether the admin panel exists.

---

## Sitemap

### D-18: Sitemap uses service-role client, not anon key

The sitemap fetches open requests and verified sellers. Using the anon key would require RLS policies to allow unauthenticated reads on these tables. Using the service-role key in a server-side `sitemap.js` is safe (it runs at build time / ISR, never in the browser) and avoids the need to write permissive RLS policies.

### D-19: Sitemap limits to 1000 wants and 500 sellers

Sitemap XML files have a practical limit of 50,000 URLs and 50MB. Capping at 1000/500 keeps build times reasonable and avoids hitting Supabase query timeouts. A paginated sitemap can be added when the platform exceeds these counts.

---

## OG Image & Favicon

### D-20: ImageResponse used for both OG image and favicon

Next.js's built-in `ImageResponse` from `next/og` generates images on-demand at the Edge, avoiding the need to commit binary assets to the repo. The OG image at `app/opengraph-image.jsx` and favicon at `app/icon.jsx` both use this pattern.

### D-21: The existing /favicon.ico link in layout.jsx is kept

`layout.jsx` still has `<link rel="icon" href="/favicon.ico" />`. The `app/icon.jsx` file makes Next.js serve the generated favicon at `/favicon.ico` automatically, so the link resolves correctly. No change to `layout.jsx` is needed.

---

## lib/supabase.js (existing file kept)

### D-22: lib/supabase.js retained for client components

The existing `lib/supabase.js` exports `supabase` (browser client) and `supabaseAdmin()` (service role). Client components (`AppProvider`, `AuthClient`, etc.) continue to import from `lib/supabase.js`. Server code imports from the new `lib/supabaseServer.js` which uses `@supabase/ssr`. This separation is deliberate — mixing them would break hydration.

---

## AppProvider mutations

### D-23: AppProvider function signatures unchanged

All existing signatures (`onPost(form, user)`, `onSubmitBid(form, req, user)`, `onCloseWant(...)`, etc.) are kept identical. The components that call them are not rewritten. Server-side concerns (auth, DB writes) are handled inside the API routes these functions call — not in the functions themselves.

### D-24: onPost still sends sellers from SELLERS array to seller-match API

`AppProvider.onPost` still passes `sellers: SELLERS` in the fetch body, matching the original code. The API route now **ignores** this field and fetches sellers from the DB instead. The field is harmless in the request body — it is simply discarded. This avoids needing to change any component that calls `onPost`.
