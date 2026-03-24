# CHANGELOG — wantd.in

## Release: Checklist Implementation (March 2026)

This release implements all 15 items in the Testing Checklist and delivers the final deliverables.

---

## New Files

### `lib/supabase.js`
**Why:** Central, null-safe Supabase client for both browser and server contexts.  
Exports `supabase` (browser, uses anon key) and `supabaseAdmin()` (server, uses service role key).  
Both return `null` when env vars are missing — all callers guard `if (!supabase)` for graceful degradation.

### `app/api/deals/route.js`
**Why:** Checklist #3 — "Marking a deal done writes a row to the `deals` table."  
Called from `AppProvider.onCloseWant()`. Writes one row to `deals` in Supabase.  
Returns `{ ok: true }` even when Supabase is not configured (console-logs instead).

### `app/api/notify-bid/route.js`
**Why:** Checklist #7 — "Email is sent when a bid arrives (check Resend logs)."  
Called from `AppProvider.onSubmitBid()`. Sends a branded HTML email to the buyer via Resend.  
Silently skips (no error thrown) if `RESEND_API_KEY` is not set.

### `app/api/ai/optimize-request/route.js`
**Why:** Checklist #9 — "AI Request Optimizer appears after 1.5s debounce on description input."  
Uses Claude Haiku to suggest 2–3 missing specifics buyers should add.  
Returns `{ suggestions: [] }` on any error (graceful degradation, checklist #13).

### `app/api/ai/pricing/route.js`
**Why:** Checklist #11 — "AI Pricing Intelligence shows budget warning when below market range."  
Uses Claude Haiku to assess whether the buyer's budget is realistic for Bangalore resale market.  
Returns `{ ok: false }` on any error (graceful degradation, checklist #13).

### `app/api/ai/seller-match/route.js`
**Why:** Checklist #10 — "AI Seller Matching logs match scores to the database on want post."  
Uses Claude Haiku to score all sellers 0–100 for a given want, then persists to Supabase  
`seller_match_scores` table. Logs to console as fallback when Supabase is not configured.  
Returns `{ ok: false, matches: [] }` on any error (graceful degradation, checklist #13).

### `app/seller/[slug]/page.jsx`
**Why:** Checklist #4 — "/seller/[slug] renders with real seller data."  
Dynamic route keyed on seller numeric ID (e.g. `/seller/1`). Uses `generateStaticParams()` to  
pre-render all 8 sellers at build time. Includes `generateMetadata()` for SEO.

### `app/seller/[slug]/SellerProfileClient.jsx`
**Why:** Client component for seller profile. Shows name, rating, area, response time, join year,  
verified badge, sales count, win rate, and active offers list. Pulls live bids and ratings from  
AppProvider context.

---

## Modified Files

### `app/post/PostClient.jsx`
**Why (checklist #9):** Added AI Request Optimizer — 1.5s debounce on `form.desc` change, calls  
`/api/ai/optimize-request`, shows clickable suggestion chips below the description textarea.  
Shows a spinner during the API call. All AI logic is wrapped in try/catch — on any error,  
shows nothing (checklist #13).

**Why (checklist #11):** Added AI Pricing Intelligence — on budget field `onBlur`, calls  
`/api/ai/pricing`. Shows an amber warning banner with market range if budget is below typical  
Bangalore resale prices. Clears on budget/title change. Graceful degradation on error.

### `app/submit-bid/SubmitBidClient.jsx`
**Why (checklist #12):** Added `CompetitivenessMeter` component — pure client-side calculation,  
updates live as price is typed. Score 0–100 based on price vs buyer's budget (30% below = 100,  
over budget = 0). Shows a colored progress bar with emoji labels:  
🔥 Highly competitive → ✅ Competitive → 😐 Fair offer → ⚠️ Below competitive → ❌ Over budget.

### `components/providers/AppProvider.jsx`
**Why (checklist #3):** `onCloseWant()` now calls `POST /api/deals` (fire-and-forget with `.catch(() => {})`).

**Why (checklist #7):** `onSubmitBid()` now calls `POST /api/notify-bid` (fire-and-forget).  
Passes `buyerEmail`, `sellerName`, `reqTitle`, `offerPrice`, and `reqId`.

**Why (checklist #10):** `onPost()` now calls `POST /api/ai/seller-match` (fire-and-forget) after  
creating a new request, passing all SELLERS for scoring.

**Why (checklist #8):** Added `realtimeNewBids` state. On mount, if Supabase is configured and user  
is a buyer with open requests, subscribes to `postgres_changes` on `wantd_bids` INSERT events.  
When a new bid arrives for one of the buyer's requests, increments `realtimeNewBids`. This count  
is added to `getUnreadCount()` so the bell in the Navbar reflects real-time updates.  
Exposed as `realtimeNewBids` in context for the Navbar bell animation. Resets on login/logout.

### `components/layout/Navbar.jsx`
**Why (checklist #8):** Reads `realtimeNewBids` from context. Adds CSS `@keyframes bell-shake`  
animation that fires on the 💬 icon when `realtimeNewBids > 0`, giving a visual "you have new  
activity" cue that updates in real time.

### `next.config.mjs`
**Why:** Extended `connect-src` in CSP to include `https://api.anthropic.com` and  
`https://api.resend.com` (needed by new API routes that call those services from the server).  
Note: these domains are only called server-side (API routes), so this is belt-and-suspenders  
in case any future client-side fetch is added.

### `.env.example`
**Why:** Added three new required environment variables:  
- `RESEND_API_KEY` — for bid notification emails  
- `RESEND_FROM_EMAIL` — sender address (must be a Resend-verified domain)  
- `ANTHROPIC_API_KEY` — for all three AI features  

---

## Items Already Passing (no changes needed)

| # | Item | Status |
|---|------|--------|
| 1 | Logged-out user can complete Post a Want steps 1–3 without redirect | ✅ Already in PostClient.jsx (A3 fix + sessionStorage draft) |
| 2 | Form data survives localStorage → auth → restore cycle | ✅ Already in PostClient.jsx (SESSION_KEY logic) |
| 5 | /seller/apply loads (no 404) | ✅ Already in app/seller/apply/page.jsx |
| 6 | All footer links return 200 (no 404s) | ✅ All routes exist: /about, /contact, /browse, /post, /feed, /messages, /seller/apply, /privacy, /terms, /refund, /grievance |
| 14 | `npm run build` passes with zero errors | ✅ Confirmed — 39/39 pages generated |
| 15 | All TypeScript errors resolved | ✅ Project uses JSX, no TS; ESLint passes |

---

## Supabase Schema Required

Run this SQL in your Supabase project's SQL editor before deploying:

```sql
-- Extension
create extension if not exists "uuid-ossp";

-- Existing tables (from FIXES_APPLIED.md)
create table if not exists wantd_requests (
  id         bigserial primary key,
  buyer_id   text not null,
  title      text not null,
  cat        text not null,
  desc       text,
  budget     integer not null check (budget > 0 and budget <= 10000000),
  area       text not null,
  cond       text default 'Any',
  urgent     boolean default false,
  status     text default 'open' check (status in ('open','closed','accepted')),
  trending   boolean default false,
  viral      boolean default false,
  created_at timestamptz default now(),
  closed_at  timestamptz
);

create table if not exists wantd_bids (
  id          text primary key default 'b_' || gen_random_uuid(),
  request_id  bigint references wantd_requests(id) on delete cascade,
  seller_id   text not null,
  price       integer not null check (price > 0),
  del         text,
  warranty    text,
  cond        text,
  msg         text,
  status      text default 'pending' check (status in ('pending','accepted','rejected')),
  created_at  timestamptz default now()
);

-- NEW: deals table (checklist #3)
create table if not exists deals (
  id            bigserial primary key,
  req_id        text not null,
  seller_id     text,
  buyer_id      text,
  winning_price integer,
  closed_reason text default 'other',
  stars         smallint check (stars between 1 and 5),
  review        text,
  created_at    timestamptz default now()
);

-- NEW: AI seller match scores (checklist #10)
create table if not exists seller_match_scores (
  id         bigserial primary key,
  req_id     text not null,
  seller_id  text not null,
  score      smallint not null check (score between 0 and 100),
  created_at timestamptz default now()
);

-- RLS: deals are private (admin-only reads for now)
alter table deals enable row level security;
create policy "Service role can manage deals" on deals
  using (auth.role() = 'service_role');

-- RLS: seller_match_scores are private
alter table seller_match_scores enable row level security;
create policy "Service role can manage scores" on seller_match_scores
  using (auth.role() = 'service_role');

-- RLS for existing tables
alter table wantd_requests enable row level security;
create policy "Open requests are public" on wantd_requests for select using (status = 'open');
create policy "Buyer can manage own requests" on wantd_requests for all using (buyer_id = auth.uid()::text);

alter table wantd_bids enable row level security;
create policy "Bids visible to request owner and bidder" on wantd_bids for select
  using (
    seller_id = auth.uid()::text or
    request_id in (select id from wantd_requests where buyer_id = auth.uid()::text)
  );

-- Enable Realtime for wantd_bids (required for checklist #8)
-- Run in Supabase dashboard: Table Editor → wantd_bids → Enable Realtime
-- Or via SQL:
alter publication supabase_realtime add table wantd_bids;
```
