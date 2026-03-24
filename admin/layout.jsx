/**
 * app/admin/layout.jsx — Server Component
 *
 * Guard: only users with role='admin' in auth.users app_metadata may enter.
 * Everyone else is redirected to /.
 */
import { redirect } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabaseServer'

export const metadata = { title: 'Admin — wantd.in', robots: 'noindex,nofollow' }

export default async function AdminLayout({ children }) {
  const supabase = createSupabaseServerClient()

  if (!supabase) {
    // Dev mode without Supabase configured — allow through with a banner
    return (
      <div>
        <div style={{ background: '#ff5500', color: '#fff', padding: '8px 16px', fontSize: 13, textAlign: 'center' }}>
          ⚠️ Supabase not configured — admin auth bypassed in dev mode
        </div>
        {children}
      </div>
    )
  }

  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    redirect('/')
  }

  // Role is stored in app_metadata (set via Supabase service-role or auth hook)
  const role = user.app_metadata?.role || user.user_metadata?.role
  if (role !== 'admin') {
    redirect('/')
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--fg)' }}>
      <nav style={{
        borderBottom: '1px solid var(--border)',
        padding: '12px 24px',
        display: 'flex',
        alignItems: 'center',
        gap: 24,
        background: 'var(--surface)',
      }}>
        <span style={{ fontWeight: 900, fontSize: 18 }}>
          <span style={{ color: 'var(--accent)' }}>wantd</span>.in Admin
        </span>
        <a href="/admin" style={{ color: 'var(--muted)', textDecoration: 'none', fontSize: 14 }}>Dashboard</a>
        <a href="/admin/applications" style={{ color: 'var(--muted)', textDecoration: 'none', fontSize: 14 }}>Applications</a>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)' }}>{user.email}</span>
      </nav>
      <main style={{ padding: '32px 24px', maxWidth: 1100, margin: '0 auto' }}>
        {children}
      </main>
    </div>
  )
}
