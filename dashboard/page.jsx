'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useApp } from '@/components/providers/AppProvider'

// ✅ FIX CRIT-06: show loading state, redirect unauthenticated users to /auth,
// not silently to a locked dashboard sub-page.
export default function DashboardRedirect() {
  const { user, hydrated } = useApp()
  const router = useRouter()

  useEffect(() => {
    if (!hydrated) return // wait for localStorage hydration
    if (!user) {
      router.replace('/auth')
      return
    }
    if (user.role === 'seller') router.replace('/dashboard/seller')
    else router.replace('/dashboard/buyer')
  }, [user, hydrated, router])

  return (
    <div style={{
      minHeight: '80vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', background: 'var(--bg)',
    }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {[0, 1, 2].map(i => (
          <div key={i} style={{
            width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)',
            animation: `ping 1.2s ease ${i * 0.2}s infinite`,
          }} />
        ))}
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 14 }}>Loading your dashboard…</p>
    </div>
  )
}
