# MIGRATION.md — wantd.in Supabase Setup Guide

Step-by-step instructions to take the project from zero to a fully running production deployment.

---

## 1. Create a Supabase Project

1. Go to [app.supabase.com](https://app.supabase.com) and sign in.
2. Click **New project**, choose your organisation.
3. Set a name (`wantd-in`), a strong database password, and select region **ap-south-1** (Mumbai — closest to Bangalore).
4. Wait ~2 minutes for provisioning.
5. In **Settings → API**, copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`

---

## 2. Run the Schema SQL

Open **SQL Editor** in the Supabase dashboard and run the following in order.

### 2a. Core tables

```sql
-- Users (mirrors auth.users, stores seller profile fields)
CREATE TABLE public.users (
  id               UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email            TEXT,
  full_name        TEXT,
  avatar_url       TEXT,
  whatsapp_phone   TEXT,          -- stored server-side, revealed only after payment
  area             TEXT,
  categories       TEXT[],
  rating           NUMERIC(3,1) DEFAULT 4.0,
  completed_sales  INT DEFAULT 0,
  response_time    TEXT,
  seller_verified  BOOLEAN NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-create public.users row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Want requests
CREATE TABLE public.wantd_requests (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  category     TEXT,
  description  TEXT,
  budget       INT,
  area         TEXT,
  condition    TEXT,
  status       TEXT NOT NULL DEFAULT 'open',  -- open | accepted | closed
  urgent       BOOLEAN DEFAULT false,
  buyer_id     UUID REFERENCES public.users(id),
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Bids (offers from sellers)
CREATE TABLE public.wantd_bids (
  id          TEXT PRIMARY KEY,
  request_id  TEXT NOT NULL REFERENCES public.wantd_requests(id),
  seller_id   UUID REFERENCES public.users(id),
  price       INT,
  message     TEXT,
  condition   TEXT,
  delivery    TEXT,
  warranty    TEXT,
  status      TEXT NOT NULL DEFAULT 'pending',  -- pending | accepted | rejected
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Deals (closed wants)
CREATE TABLE public.deals (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  req_id        TEXT NOT NULL,
  buyer_id      UUID REFERENCES public.users(id),
  seller_id     UUID REFERENCES public.users(id),
  winning_price INT,
  closed_reason TEXT,
  stars         INT CHECK (stars BETWEEN 1 AND 5),
  review        TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Seller applications
CREATE TABLE public.seller_applications (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID REFERENCES public.users(id),
  full_name        TEXT,
  phone            TEXT,
  areas            TEXT[],
  categories       TEXT[],
  id_document_url  TEXT,
  gst_url          TEXT,
  shop_photo_url   TEXT,
  status           TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  reviewed_at      TIMESTAMPTZ,
  reviewed_by      UUID REFERENCES public.users(id),
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- Payment intents
CREATE TABLE public.payment_intents (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id             UUID REFERENCES public.users(id),
  seller_id            UUID REFERENCES public.users(id),
  req_id               TEXT,
  razorpay_order_id    TEXT UNIQUE,
  razorpay_payment_id  TEXT,
  amount_paise         INT,
  currency             TEXT DEFAULT 'INR',
  status               TEXT NOT NULL DEFAULT 'pending',
    -- pending | paid | captured | failed | refunded
  paid_at              TIMESTAMPTZ,
  captured_at          TIMESTAMPTZ,
  failed_at            TIMESTAMPTZ,
  failure_reason       TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

-- Phone reveal audit log
CREATE TABLE public.phone_reveal_audit (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id   UUID REFERENCES public.users(id),
  buyer_id    UUID REFERENCES public.users(id),
  req_id      TEXT,
  intent_id   UUID REFERENCES public.payment_intents(id),
  revealed_at TIMESTAMPTZ DEFAULT NOW()
);

-- AI seller match scores
CREATE TABLE public.seller_match_scores (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  req_id     TEXT,
  seller_id  TEXT,
  score      INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Messages
CREATE TABLE public.messages (
  id           TEXT PRIMARY KEY,
  want_id      TEXT,
  conv_key     TEXT,
  sender_id    TEXT,
  sender_name  TEXT,
  sender_role  TEXT,
  receiver_id  TEXT,
  body         TEXT,
  read         BOOLEAN DEFAULT false,
  type         TEXT DEFAULT 'message',
  buyer_id     TEXT,
  seller_id    TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
```

### 2b. Row-Level Security (RLS)

```sql
-- Enable RLS on all tables
ALTER TABLE public.users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wantd_requests     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wantd_bids         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deals              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_intents    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phone_reveal_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_match_scores ENABLE ROW LEVEL SECURITY;

-- public.users: anyone can read seller profiles; users update only their own row
CREATE POLICY "Public seller profiles are readable"
  ON public.users FOR SELECT USING (seller_verified = true OR auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "New users can insert their own row"
  ON public.users FOR INSERT WITH CHECK (auth.uid() = id);

-- wantd_requests: open requests are public; only buyer can insert/update own
CREATE POLICY "Open requests are public"
  ON public.wantd_requests FOR SELECT USING (status = 'open' OR buyer_id = auth.uid());

CREATE POLICY "Buyers can create requests"
  ON public.wantd_requests FOR INSERT WITH CHECK (buyer_id = auth.uid());

CREATE POLICY "Buyers can update own requests"
  ON public.wantd_requests FOR UPDATE USING (buyer_id = auth.uid());

-- wantd_bids: seller can insert; buyer can read bids on their request
CREATE POLICY "Sellers can submit bids"
  ON public.wantd_bids FOR INSERT WITH CHECK (seller_id = auth.uid());

CREATE POLICY "Buyers can read bids on their requests"
  ON public.wantd_bids FOR SELECT
  USING (
    seller_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.wantd_requests r
      WHERE r.id = request_id AND r.buyer_id = auth.uid()
    )
  );

-- payment_intents: only own buyer/seller
CREATE POLICY "Buyers see own payment intents"
  ON public.payment_intents FOR SELECT USING (buyer_id = auth.uid() OR seller_id = auth.uid());

CREATE POLICY "Service role manages payment intents"
  ON public.payment_intents FOR ALL USING (true);  -- API routes use service role

-- seller_applications: only the applicant
CREATE POLICY "Applicants see own application"
  ON public.seller_applications FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Applicants can apply"
  ON public.seller_applications FOR INSERT WITH CHECK (user_id = auth.uid());

-- messages: only participants
CREATE POLICY "Message participants can read"
  ON public.messages FOR SELECT
  USING (sender_id = auth.uid()::text OR receiver_id = auth.uid()::text);

CREATE POLICY "Authenticated users can send messages"
  ON public.messages FOR INSERT WITH CHECK (sender_id = auth.uid()::text);

-- phone_reveal_audit: only own records
CREATE POLICY "Buyers see own reveal log"
  ON public.phone_reveal_audit FOR SELECT USING (buyer_id = auth.uid());

-- seller_match_scores: readable by all authenticated (non-sensitive)
CREATE POLICY "Authenticated users can read match scores"
  ON public.seller_match_scores FOR SELECT USING (auth.role() = 'authenticated');
```

### 2c. Indexes

```sql
CREATE INDEX idx_wantd_requests_status  ON public.wantd_requests(status);
CREATE INDEX idx_wantd_requests_buyer   ON public.wantd_requests(buyer_id);
CREATE INDEX idx_wantd_bids_request     ON public.wantd_bids(request_id);
CREATE INDEX idx_wantd_bids_seller      ON public.wantd_bids(seller_id);
CREATE INDEX idx_payment_intents_order  ON public.payment_intents(razorpay_order_id);
CREATE INDEX idx_payment_intents_buyer  ON public.payment_intents(buyer_id, seller_id, req_id);
CREATE INDEX idx_seller_apps_status     ON public.seller_applications(status);
CREATE INDEX idx_messages_conv          ON public.messages(conv_key);
CREATE INDEX idx_phone_audit_buyer      ON public.phone_reveal_audit(buyer_id);
```

---

## 3. Enable Google OAuth

1. Go to [console.cloud.google.com](https://console.cloud.google.com).
2. Create a new project or select an existing one.
3. Navigate to **APIs & Services → Credentials → Create Credentials → OAuth 2.0 Client ID**.
4. Application type: **Web application**.
5. Authorised redirect URIs — add both:
   - `https://YOUR_PROJECT.supabase.co/auth/v1/callback`
   - `http://localhost:3000/auth/v1/callback` (for local dev)
6. Copy **Client ID** and **Client Secret**.
7. In Supabase → **Authentication → Providers → Google**:
   - Toggle **Enable**.
   - Paste Client ID and Client Secret.
   - Save.

---

## 4. Enable Email OTP (Magic Link / OTP)

1. In Supabase → **Authentication → Providers → Email**:
   - **Enable Email provider**: on
   - **Confirm email**: on (recommended for production)
   - **Secure email change**: on
2. In **Authentication → Email Templates**, customise the OTP and Magic Link templates to match wantd.in branding (dark background, orange accent `#ff5500`).
3. For production, configure a custom SMTP sender in **Authentication → SMTP Settings** using your Resend or SendGrid credentials so emails come from `noreply@wantd.in`.

---

## 5. Enable Realtime on Tables

1. In Supabase → **Database → Replication**.
2. Find the **Realtime** section and enable it for:
   - `public.wantd_bids`
   - `public.messages`
3. These are the only two tables the client subscribes to. Enabling realtime on others (like `payment_intents`) is not needed and wastes resources.

---

## 6. Set Up Razorpay Webhook

1. Log into [dashboard.razorpay.com](https://dashboard.razorpay.com).
2. Go to **Settings → Webhooks → Add New Webhook**.
3. **Webhook URL**: `https://www.wantd.in/api/webhooks/razorpay`
4. **Secret**: generate a strong random string (e.g. `openssl rand -hex 32`). Copy it.
5. **Active Events**: check both:
   - `payment.captured`
   - `payment.failed`
6. Save. Copy the **Secret** value into your `.env.local` as `RAZORPAY_WEBHOOK_SECRET` and into Vercel's env vars.

---

## 7. Grant Admin Role to First Admin User

After the first admin user signs up, run this in the Supabase SQL Editor:

```sql
-- Replace with the actual admin user's UUID from auth.users
UPDATE auth.users
SET raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'::jsonb
WHERE email = 'your-admin@email.com';
```

The admin layout reads `user.app_metadata.role` server-side, so there is no client-side way to spoof this.

---

## 8. Vercel Environment Variables

Add the following in **Vercel Dashboard → Project → Settings → Environment Variables**:

| Variable | Where to get it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API |
| `NEXT_PUBLIC_SITE_URL` | `https://www.wantd.in` |
| `RAZORPAY_KEY_ID` | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | Razorpay Dashboard → Settings → API Keys |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Same as `RAZORPAY_KEY_ID` |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay Dashboard → Webhooks |
| `RESEND_API_KEY` | resend.com → API Keys |
| `RESEND_FROM_EMAIL` | `noreply@wantd.in` |
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `UPSTASH_REDIS_REST_URL` | console.upstash.com (optional) |
| `UPSTASH_REDIS_REST_TOKEN` | console.upstash.com (optional) |

Ensure all variables are set for **Production**, **Preview**, and **Development** environments as appropriate. Never set `SUPABASE_SERVICE_ROLE_KEY` for client-side (non-`NEXT_PUBLIC_`) environments.

---

## 9. Seed Development Data (Optional)

With the app running locally and Supabase configured:

```bash
curl -X POST http://localhost:3000/api/seed
```

This inserts the `INITIAL_REQUESTS`, `INITIAL_BIDS`, and `SELLERS` from `lib/data.js`. The endpoint is blocked in production (`NODE_ENV` check).

---

## 10. Verify Deployment

After deploying to Vercel:

1. Visit `/auth` and sign in with Google — confirm redirect works.
2. Post a want at `/post` — confirm it appears in `/browse`.
3. Visit `/admin` with a non-admin account — confirm redirect to `/`.
4. Visit `/admin` with the admin account — confirm stats page loads.
5. Test a Razorpay payment in test mode — confirm webhook fires and `payment_intents.status` updates to `captured` in Supabase.
