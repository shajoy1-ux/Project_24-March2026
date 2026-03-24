'use client'

import { useState, useMemo } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useApp } from '@/components/providers/AppProvider'
import { fmtINR } from '@/lib/helpers'
import { CAT_ICONS, CONDITIONS } from '@/lib/data'

// Competitiveness score: 0-100 based on price vs budget
// 100 = 30% below budget (very competitive), 0 = over budget
function calcCompetitiveness(price, budget) {
  if (!price || !budget || price <= 0 || budget <= 0) return null
  const pct = (budget - price) / budget  // positive = below budget
  if (pct >= 0.30) return 100
  if (pct <= -0.05) return 0
  return Math.max(0, Math.round((pct + 0.05) / 0.35 * 100))
}

function CompetitivenessMeter({ price, budget }) {
  const score = calcCompetitiveness(price, budget)
  if (score === null) return null

  const label =
    score >= 80 ? { text: '🔥 Highly competitive', color: '#22c55e' } :
    score >= 55 ? { text: '✅ Competitive',         color: '#4ade80' } :
    score >= 30 ? { text: '😐 Fair offer',           color: '#fbbf24' } :
    score > 0   ? { text: '⚠️ Below competitive',    color: '#fb923c' } :
                  { text: '❌ Over budget',           color: '#f87171' }

  const barColor =
    score >= 80 ? '#22c55e' :
    score >= 55 ? '#4ade80' :
    score >= 30 ? '#fbbf24' :
    score > 0   ? '#fb923c' : '#f87171'

  return (
    <div style={{ marginTop: 10, background: 'var(--surface)', border: '1px solid #272729', borderRadius: 10, padding: '10px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Competitiveness</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: label.color }}>{label.text}</span>
      </div>
      <div style={{ height: 6, background: '#272729', borderRadius: 6, overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${score}%`,
          background: barColor,
          borderRadius: 6,
          transition: 'width 0.3s ease, background 0.3s ease',
        }} />
      </div>
    </div>
  )
}

export function SubmitBidClient() {
  const { user, requests, onSubmitBid, getMySellerApplication } = useApp()
  const searchParams = useSearchParams()
  const router = useRouter()
  const reqId = parseInt(searchParams.get('reqId'))
  const req = requests.find((r) => r.id === reqId)

  const [form, setForm] = useState({ price: '', del: '', cond: 'Like New', warranty: '', msg: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }))

  // FIX HIGH-02: require verified seller status
  const myApp = user ? getMySellerApplication(user.email) : null
  const isApprovedSeller = myApp?.status === 'approved'

  const priceNum = parseInt(form.price) || 0
  const savingsVsBudget = req ? (req.budget - priceNum) : 0

  const submit = () => {
    if (!form.price || isNaN(form.price) || parseInt(form.price) <= 0) { setError('Enter a valid offer price'); return }
    if (parseInt(form.price) > (req?.budget || 0) * 2) { setError('Price cannot be more than 2× the buyer\'s budget'); return }
    if (!form.del.trim()) { setError('Enter delivery / meet-up time'); return }
    if (!form.msg.trim() || form.msg.length < 30) { setError('Add a message to the buyer (min 30 characters)'); return }
    setError('')
    setLoading(true)
    setTimeout(() => {
      const result = onSubmitBid(form, req, user)
      if (result) router.push('/my-bids?success=1')
      else { setLoading(false); setError('Could not submit offer. Please try again.') }
    }, 700)
  }

  if (!user || user.role !== 'seller') {
    return (
      <div style={centreWrap}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🔒</div>
          <h2 style={{ fontWeight: 800, fontSize: 22, color: 'var(--fg)', marginBottom: 12 }}>Seller account required</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>Sign in as a seller to submit offers on buyer requests.</p>
          <Link href="/auth?intent=bid" style={{ ...btnPrimary, textDecoration: 'none' }}>Sign In as Seller →</Link>
        </div>
      </div>
    )
  }

  if (!isApprovedSeller) {
    return (
      <div style={centreWrap}>
        <div style={{ textAlign: 'center', maxWidth: 460 }}>
          <div style={{ fontSize: 52, marginBottom: 16 }}>🛡️</div>
          <h2 style={{ fontWeight: 800, fontSize: 22, color: 'var(--fg)', marginBottom: 10 }}>Seller verification required</h2>
          <p style={{ color: 'var(--muted)', lineHeight: 1.7, marginBottom: 24, fontSize: 14 }}>
            {myApp?.status === 'pending'
              ? "Your application is under review. We'll notify you within 24–48 hours once approved."
              : 'Complete the seller verification process to start submitting offers on buyer requests.'}
          </p>
          {!myApp && (
            <Link href="/seller/apply" style={{ ...btnPrimary, textDecoration: 'none' }}>Apply for Seller Verification →</Link>
          )}
          {myApp?.status === 'pending' && (
            <Link href="/seller/status" style={{ ...btnSecondary, textDecoration: 'none' }}>Check Application Status →</Link>
          )}
        </div>
      </div>
    )
  }

  if (!req) {
    return (
      <div style={centreWrap}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🔍</div>
          <h2 style={{ fontWeight: 800, fontSize: 22, color: 'var(--fg)', marginBottom: 12 }}>Request not found</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>This want may have been closed or the link is incorrect.</p>
          <Link href="/browse" style={{ ...btnPrimary, textDecoration: 'none' }}>Browse Requests →</Link>
        </div>
      </div>
    )
  }

  if (req.status !== 'open') {
    return (
      <div style={centreWrap}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🔒</div>
          <h2 style={{ fontWeight: 800, fontSize: 22, color: 'var(--fg)', marginBottom: 12 }}>This want is closed</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>The buyer has already found what they needed.</p>
          <Link href="/browse" style={{ ...btnPrimary, textDecoration: 'none' }}>Browse Open Requests →</Link>
        </div>
      </div>
    )
  }

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', padding: '40px 24px 80px' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>

        <Link href="/browse" style={{ ...btnGhost, display: 'inline-flex', marginBottom: 20, alignItems: 'center', gap: 6, textDecoration: 'none' }}>
          ← Back to requests
        </Link>

        <h1 style={{ fontWeight: 900, fontSize: 28, color: 'var(--fg)', marginBottom: 6 }}>Submit Your Offer</h1>
        <p style={{ fontSize: 15, color: 'var(--muted)', marginBottom: 32 }}>Make a compelling offer to win this buyer's business.</p>

        {/* Requirement summary */}
        <div style={{ background: 'var(--surface)', border: '1px solid rgba(255,85,0,0.2)', borderRadius: 16, padding: '16px 20px', marginBottom: 28, display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ fontSize: 36, flexShrink: 0 }}>{CAT_ICONS[req.cat]}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--fg)', marginBottom: 4 }}>{req.title}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <span>Budget: <strong style={{ color: '#22c55e' }}>₹{fmtINR(req.budget)}</strong></span>
              <span>📍 {req.area}</span>
              <span>{req.cond !== 'Any' ? req.cond : 'Any condition'}</span>
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--accent)' }}>{req.bids}</div>
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>offers</div>
          </div>
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid #272729', borderRadius: 12, padding: '14px 16px', marginBottom: 28 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 6 }}>Buyer's Requirements</div>
          <p style={{ fontSize: 14, color: 'var(--fg-sub)', lineHeight: 1.7, margin: 0 }}>{req.desc}</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Price field with competitiveness meter (checklist #12) */}
          <Field label="Your Offer Price (₹) *">
            <input
              style={inputSt}
              type="number"
              placeholder={`e.g. ${Math.round(req.budget * 0.92)}`}
              value={form.price}
              onChange={set('price')}
              min={1}
              max={req.budget * 2}
            />
            {form.price && !isNaN(form.price) && parseInt(form.price) > 0 && (
              <div style={{ marginTop: 6, fontSize: 13, color: savingsVsBudget >= 0 ? '#22c55e' : '#f87171', fontWeight: 600 }}>
                {savingsVsBudget >= 0
                  ? `✓ Buyer saves ₹${fmtINR(savingsVsBudget)} vs their budget`
                  : `⚠ ₹${fmtINR(Math.abs(savingsVsBudget))} over buyer's budget`}
              </div>
            )}
            {/* Competitiveness meter — updates live as price is typed (checklist #12) */}
            <CompetitivenessMeter price={priceNum} budget={req.budget} />
          </Field>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Field label="Delivery / Meet-up Time *">
              <input style={inputSt} type="text" placeholder="e.g. Same day, 2–3 days" value={form.del} onChange={set('del')} maxLength={60} />
            </Field>
            <Field label="Item Condition">
              <select style={inputSt} value={form.cond} onChange={set('cond')}>
                {CONDITIONS.slice(1).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>

          <Field label="Warranty Details">
            <input style={inputSt} type="text" placeholder="e.g. 6 months seller warranty, Apple warranty till 2026" value={form.warranty} onChange={set('warranty')} maxLength={100} />
          </Field>

          <Field label="Message to Buyer *" hint="Introduce yourself, describe the item, why they should choose your offer.">
            <textarea
              style={{ ...inputSt, resize: 'vertical', minHeight: 120 }}
              placeholder="Hi! I have exactly what you're looking for. The item is [condition], [spec details], [warranty]..."
              value={form.msg}
              onChange={set('msg')}
              maxLength={500}
            />
            <div style={{ fontSize: 11, color: form.msg.length < 30 ? '#f87171' : 'var(--muted)', textAlign: 'right', marginTop: 4 }}>
              {form.msg.length}/500 {form.msg.length < 30 && '(min 30)'}
            </div>
          </Field>

          {error && (
            <div style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.25)', borderRadius: 12, padding: '12px 16px', fontSize: 14, color: '#f87171' }}>
              {error}
            </div>
          )}

          <button onClick={submit} disabled={loading} className="btn-hover"
            style={{ ...btnPrimary, width: '100%', fontSize: 16, padding: '16px', opacity: loading ? 0.7 : 1, justifyContent: 'center' }}>
            {loading ? 'Submitting…' : '🎯 Submit Offer →'}
          </button>

          <p style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center' }}>
            By submitting, you commit to honouring this offer if the buyer accepts.
          </p>
        </div>
      </div>
    </div>
  )
}

function Field({ label, hint, children }) {
  return (
    <div>
      {label && <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 7, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</label>}
      {children}
      {hint && <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 5 }}>{hint}</p>}
    </div>
  )
}

const centreWrap = { minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40 }
const inputSt = { width: '100%', background: '#1a1a1c', border: '1px solid #272729', borderRadius: 12, padding: '12px 16px', color: 'var(--fg)', fontSize: 15, fontFamily: 'inherit', boxSizing: 'border-box' }
const btnPrimary = { background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 12, padding: '12px 22px', fontSize: 15, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7, fontFamily: 'inherit' }
const btnSecondary = { background: 'transparent', color: 'var(--fg)', border: '1px solid #272729', borderRadius: 12, padding: '12px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'inherit' }
const btnGhost = { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontFamily: 'inherit', fontSize: 14, padding: 0 }
