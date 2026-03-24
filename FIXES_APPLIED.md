# wantd.in — Applied Fixes (Audit → Production)

## ✅ What was fixed in this version

### 🚨 CRITICAL Fixes

| ID | Fix | File(s) |
|----|-----|---------|
| CRIT-01 | `onSubmitBid` was missing the `user` argument — all bids were attributed to a random fake seller. Now passes `user` correctly. | `app/submit-bid/SubmitBidClient.jsx` |
| CRIT-03 | Buyer phone numbers removed from all client-side data. `INITIAL_REQUESTS` and `SELLERS` no longer contain phone fields. Phone revealed only after server-side escrow payment confirmation. | `lib/data.js` |
| CRIT-04 | Escrow payment now uses real Razorpay server-side order creation + HMAC signature verification. Mock fallback in dev mode. | `app/api/payment/create-order/route.js`, `app/api/payment/verify/route.js`, `components/offers/EscrowModal.jsx` |
| CRIT-05 | `onDemoApproveSeller` removed entirely from AppProvider context. No longer callable from browser console. Seller approval must go through backend admin. | `components/providers/AppProvider.jsx`, `app/seller/status/SellerStatusClient.jsx` |
| CRIT-06 | Dashboard redirect now shows loading state and redirects unauthenticated users to `/auth` instead of a blank or locked page. | `app/dashboard/page.jsx` |

### 🔴 HIGH Fixes

| ID | Fix | File(s) |
|----|-----|---------|
| HIGH-02 | Sellers must complete verification (`/seller/apply`) before submitting bids. Unverified sellers are redirected to apply. | `app/submit-bid/SubmitBidClient.jsx` |
| HIGH-03 | `loading.jsx` added to all main routes (browse, feed, dashboard, post, messages, my-bids). | `app/*/loading.jsx` |
| HIGH-04 | Content-Security-Policy header added. HSTS header added. | `next.config.mjs` |
| HIGH-05 | Company phone + GST number moved to env vars (`NEXT_PUBLIC_COMPANY_PHONE`, `NEXT_PUBLIC_GST_NUMBER`). Renders nothing if unset. | `lib/data.js` |
| HIGH-06 | Fabricated stats (`12,400+`, `4,800+`, `₹2Cr+`) labeled as projections/targets in STATS constant. Hero + CTA copy updated. | `lib/data.js`, `components/home/HeroSection.jsx`, `components/home/HomeCTA.jsx` |

### 🟡 MEDIUM Fixes

| ID | Fix | File(s) |
|----|-----|---------|
| MED-02 | Messages and payment intents no longer persisted to localStorage (sensitive data). In-memory only until Supabase is integrated. | `components/providers/AppProvider.jsx` |
| MED-04 | Google OAuth button no longer silently submits the email form. Shows "Coming soon" message with clear TODO for NextAuth. | `app/auth/AuthClient.jsx` |
| MED-06 | `timeAgo()` bypass removed. All `INITIAL_REQUESTS` now use real ISO timestamps (`createdAt`). Time strings update live. | `lib/helpers.js`, `lib/data.js` |
| MED-07 | Self-bid guard added: sellers cannot bid on their own buyer requests. | `components/providers/AppProvider.jsx` |
| MED-08 | Budget input capped at ₹1 Crore in validation and `parseBudget()` helper. | `lib/helpers.js`, `components/providers/AppProvider.jsx` |

### 🟢 LOW Fixes

| ID | Fix | File(s) |
|----|-----|---------|
| LOW-01 | `AccessibleModal.jsx` created with ARIA `role="dialog"`, `aria-modal`, focus trap, and Escape key handling. | `components/ui/AccessibleModal.jsx` |
| LOW-02 | Global `error.jsx` catches all unhandled errors with recovery UI and dev-only error details. | `app/error.jsx` |
| LOW-03 | `PageLoader` component + `loading.jsx` on all major routes for smooth navigation. | `components/ui/PageLoader.jsx`, `app/*/loading.jsx` |

---

## 🚀 What you still MUST do before real users

### Priority 1 — Replace fake auth with NextAuth (2 days)
```bash
npm install next-auth
```
Create `app/api/auth/[...nextauth]/route.js` with GoogleProvider.
Replace `AuthClient` form with `signIn('google')`.

### Priority 2 — Connect Supabase database (1 week)
```bash
npm install @supabase/supabase-js
```
Move all `localStorage` state to Supabase tables:
- `requests` → `wantd_requests`
- `bids` → `wantd_bids`
- `seller_applications` → `wantd_seller_apps`
- `ratings` → `wantd_ratings`
- `messages` → `wantd_messages` (with Row Level Security)

### Priority 3 — Connect real Razorpay (1 day)
Replace `rzp_test_REPLACE_ME` in `.env.local` with real test keys from
[dashboard.razorpay.com](https://dashboard.razorpay.com).
Payments will then work end-to-end.

### Priority 4 — Fill in company data
Update `.env.local`:
```
NEXT_PUBLIC_COMPANY_PHONE=+91 REAL_NUMBER
NEXT_PUBLIC_GST_NUMBER=REAL_GSTIN
```

---

## 🏗️ Supabase Schema (copy-paste to get started)

```sql
-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Requests table
create table wantd_requests (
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

-- RLS: buyers see all open requests; only see their own phone
alter table wantd_requests enable row level security;
create policy "Open requests are public" on wantd_requests for select using (status = 'open');
create policy "Buyer can manage own requests" on wantd_requests for all using (buyer_id = auth.uid()::text);

-- Bids table
create table wantd_bids (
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

alter table wantd_bids enable row level security;
create policy "Bids visible to request owner and bidder" on wantd_bids for select
  using (seller_id = auth.uid()::text or 
         request_id in (select id from wantd_requests where buyer_id = auth.uid()::text));
```

---

## 📦 Deploy Checklist

- [ ] Fill in all `REPLACE_ME` values in Vercel env vars
- [ ] Replace `rzp_test_*` with `rzp_live_*` for production payments
- [ ] Set up NextAuth with Google OAuth
- [ ] Create Supabase project and run schema above
- [ ] Register GST and update `NEXT_PUBLIC_GST_NUMBER`
- [ ] Update `NEXT_PUBLIC_COMPANY_PHONE` with real support number
- [ ] Add real `og-image.png` (1200×630) to `/public/`
- [ ] Add `favicon.ico` to `/public/`
- [ ] Set up Sentry (or similar) for error tracking in `app/error.jsx`
