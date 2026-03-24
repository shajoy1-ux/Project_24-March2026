'use client'

import { useEffect } from 'react'
import Link from 'next/link'

// ✅ FIX LOW-02: Global error boundary catches all unhandled errors
export default function GlobalError({ error, reset }) {
  useEffect(() => {
    // In production: send to error tracking (e.g. Sentry)
    console.error('[wantd.in] Unhandled error:', error)
  }, [error])

  const handleReset = () => {
    // Clear potentially corrupted localStorage before retrying
    try { localStorage.removeItem('wantd_requests'); localStorage.removeItem('wantd_bids') } catch {}
    reset()
  }

  return (
    <div style={{
      minHeight: '80vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg)', padding: '40px 24px', textAlign: 'center',
    }}>
      <div style={{ fontSize: 56, marginBottom: 20 }}>⚠️</div>
      <h2 style={{ fontWeight: 900, fontSize: 24, color: 'var(--fg)', marginBottom: 12 }}>
        Something went wrong
      </h2>
      <p style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 28, maxWidth: 380, lineHeight: 1.7 }}>
        An unexpected error occurred. This has been logged. Try refreshing — if the problem persists, clear your browser cache.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          onClick={handleReset}
          style={{
            background: 'var(--accent)', color: '#fff', border: 'none',
            borderRadius: 12, padding: '12px 28px', fontSize: 15,
            fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          Try Again
        </button>
        <Link href="/" style={{
          background: 'transparent', color: 'var(--fg)',
          border: '1px solid #272729', borderRadius: 12,
          padding: '11px 24px', fontSize: 14, fontWeight: 600,
          textDecoration: 'none', display: 'inline-flex', alignItems: 'center',
        }}>
          ← Go Home
        </Link>
      </div>
      {process.env.NODE_ENV !== 'production' && (
        <details style={{ marginTop: 28, textAlign: 'left', maxWidth: 600 }}>
          <summary style={{ fontSize: 12, color: 'var(--muted)', cursor: 'pointer' }}>
            Error details (dev only)
          </summary>
          <pre style={{ fontSize: 11, color: '#f87171', marginTop: 8, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
            {error?.message}\n{error?.stack}
          </pre>
        </details>
      )}
    </div>
  )
}
