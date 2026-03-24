'use client'

import Link from 'next/link'
import { useApp } from '@/components/providers/AppProvider'
import { SELLERS } from '@/lib/data'
import { fmtINR, timeAgo } from '@/lib/helpers'
import { CAT_ICONS } from '@/lib/data'

export function SellerProfileClient({ slug }) {
  const { bids, requests, getSellerRating } = useApp()

  // Find seller by numeric id (slug is stringified id)
  const seller = SELLERS.find((s) => String(s.id) === String(slug))

  if (!seller) {
    return (
      <div style={centreWrap}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 52, marginBottom: 16 }}>🔍</div>
          <h2 style={{ fontWeight: 800, fontSize: 22, color: 'var(--fg)', marginBottom: 10 }}>Seller not found</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 24 }}>This seller profile doesn't exist or has been removed.</p>
          <Link href="/browse" style={{ ...btnPrimary, textDecoration: 'none' }}>Browse Requests →</Link>
        </div>
      </div>
    )
  }

  // Aggregate ratings from context
  const ctxRating = getSellerRating(String(seller.id))
  const displayRating = ctxRating?.avg ?? seller.rating
  const displayCount  = ctxRating?.count ?? seller.sales

  // Find all bids this seller has submitted (matched by seller.id)
  const sellerBids = Object.entries(bids).flatMap(([reqId, bidArr]) =>
    bidArr
      .filter((b) => String(b.seller?.id) === String(seller.id))
      .map((b) => ({
        ...b,
        req: requests.find((r) => String(r.id) === reqId),
      }))
  )

  const activeBids = sellerBids.filter((b) => b.req?.status === 'open').slice(0, 6)
  const wonBids    = sellerBids.filter((b) => b.status === 'accepted').length
  const winRate    = sellerBids.length ? Math.round((wonBids / sellerBids.length) * 100) : 0

  const stars = Math.round(displayRating)

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', padding: '40px 24px 80px' }}>
      <div style={{ maxWidth: 820, margin: '0 auto' }}>

        <Link href="/browse" style={{ ...btnGhost, display: 'inline-flex', marginBottom: 24, alignItems: 'center', gap: 6, textDecoration: 'none' }}>
          ← Back
        </Link>

        {/* Profile card */}
        <div style={{ background: 'var(--surface)', border: '1px solid #272729', borderRadius: 20, padding: '28px 28px 24px', marginBottom: 28 }}>
          <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>

            {/* Avatar */}
            <div style={{
              width: 80, height: 80, borderRadius: 20,
              background: 'rgba(255,85,0,0.1)', border: '2px solid rgba(255,85,0,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 38, flexShrink: 0,
            }}>
              {seller.img}
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                <h1 style={{ fontWeight: 900, fontSize: 'clamp(20px,4vw,26px)', color: 'var(--fg)', margin: 0 }}>
                  {seller.name}
                </h1>
                {seller.verified && (
                  <span style={{
                    background: 'rgba(34,197,94,0.1)', color: '#22c55e',
                    border: '1px solid rgba(34,197,94,0.3)', borderRadius: 100,
                    padding: '3px 10px', fontSize: 11, fontWeight: 700,
                  }}>
                    ✓ Verified Seller
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>📍 {seller.area}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>⚡ Responds {seller.responseTime}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>📅 Since {seller.joinedYear}</span>
              </div>

              {/* Star rating */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', gap: 2 }}>
                  {[1,2,3,4,5].map((n) => (
                    <span key={n} style={{ fontSize: 16, color: n <= stars ? '#fbbf24' : '#3a3a3c' }}>★</span>
                  ))}
                </div>
                <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--fg)' }}>{displayRating}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>· {displayCount.toLocaleString('en-IN')} sales</span>
              </div>
            </div>

            {/* Quick stats */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {[
                { label: 'Sales',    value: displayCount.toLocaleString('en-IN'), color: 'var(--fg)' },
                { label: 'Win Rate', value: sellerBids.length ? `${winRate}%` : '—',  color: winRate >= 40 ? '#22c55e' : 'var(--fg)' },
                { label: 'Active',   value: activeBids.length, color: 'var(--accent)' },
              ].map(({ label, value, color }) => (
                <div key={label} style={{
                  background: 'var(--bg)', border: '1px solid #272729', borderRadius: 12,
                  padding: '12px 18px', textAlign: 'center', minWidth: 80,
                }}>
                  <div style={{ fontWeight: 800, fontSize: 20, color }}>{value}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Active bids section */}
        <div>
          <h2 style={{ fontWeight: 800, fontSize: 18, color: 'var(--fg)', marginBottom: 16 }}>
            Active Offers ({activeBids.length})
          </h2>

          {activeBids.length === 0 ? (
            <div style={{ background: 'var(--surface)', border: '1px solid #272729', borderRadius: 14, padding: '32px', textAlign: 'center' }}>
              <div style={{ fontSize: 36, marginBottom: 12 }}>🏁</div>
              <p style={{ color: 'var(--muted)', fontSize: 14 }}>No active offers right now. Check back soon.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {activeBids.map((bid) => (
                <BidCard key={bid.id} bid={bid} />
              ))}
            </div>
          )}
        </div>

        {/* CTA for buyers */}
        <div style={{
          marginTop: 32, background: 'rgba(255,85,0,0.04)', border: '1px solid rgba(255,85,0,0.18)',
          borderRadius: 16, padding: '20px 24px', display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap',
        }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--fg)', marginBottom: 4 }}>
              Need what {seller.name} sells?
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              Post your requirement and let verified sellers like {seller.name.split(' ')[0]} compete for your business.
            </div>
          </div>
          <Link href="/post" style={{ ...btnPrimary, textDecoration: 'none', flexShrink: 0 }}>
            + Post a Want
          </Link>
        </div>
      </div>
    </div>
  )
}

function BidCard({ bid }) {
  const req = bid.req
  if (!req) return null
  return (
    <div style={{
      background: 'var(--surface)', border: '1px solid #272729', borderRadius: 14,
      padding: '16px 20px', display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap',
    }}>
      <div style={{ fontSize: 28, flexShrink: 0 }}>{CAT_ICONS[req.cat] || '🔌'}</div>
      <div style={{ flex: 1, minWidth: 160 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--fg)', marginBottom: 4 }}>
          {req.title}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span>📍 {req.area}</span>
          <span>{timeAgo(bid.createdAt)}</span>
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 18, color: '#22c55e' }}>₹{fmtINR(bid.price)}</div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Offer price</div>
      </div>
      <Link href={`/want/${req.id}`} style={{
        background: 'var(--bg)', border: '1px solid #272729', borderRadius: 10,
        padding: '8px 16px', fontSize: 13, fontWeight: 600, color: 'var(--fg)',
        textDecoration: 'none', flexShrink: 0,
      }}>
        View →
      </Link>
    </div>
  )
}

const centreWrap  = { minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px' }
const btnPrimary  = { background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 12, padding: '12px 22px', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7, fontFamily: 'inherit' }
const btnGhost    = { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontFamily: 'inherit', fontSize: 14, padding: 0 }
