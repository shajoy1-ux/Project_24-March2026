/**
 * app/admin/page.jsx — Server Component
 * Stats overview: pending applications, today's deals, active wants.
 */
import { createSupabaseServerClient, supabaseAdmin } from '@/lib/supabaseServer'

async function getStats() {
  const db = supabaseAdmin()
  if (!db) return { pendingApps: 0, dealsToday: 0, activeWants: 0 }

  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  const [{ count: pendingApps }, { count: dealsToday }, { count: activeWants }] = await Promise.all([
    db.from('seller_applications').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
    db.from('deals').select('*', { count: 'exact', head: true }).gte('created_at', todayStart.toISOString()),
    db.from('wantd_requests').select('*', { count: 'exact', head: true }).eq('status', 'open'),
  ])

  return {
    pendingApps:  pendingApps  ?? 0,
    dealsToday:   dealsToday   ?? 0,
    activeWants:  activeWants  ?? 0,
  }
}

const card = {
  background:   'var(--surface)',
  border:       '1px solid var(--border)',
  borderRadius: 16,
  padding:      '28px 32px',
  minWidth:     180,
}

export default async function AdminPage() {
  const stats = await getStats()

  return (
    <div>
      <h1 style={{ fontWeight: 900, fontSize: 28, marginBottom: 8 }}>Admin Dashboard</h1>
      <p style={{ color: 'var(--muted)', marginBottom: 32 }}>Platform overview</p>

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div style={card}>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.06em' }}>
            Pending Applications
          </div>
          <div style={{ fontSize: 40, fontWeight: 900, color: stats.pendingApps > 0 ? '#ff5500' : 'var(--fg)' }}>
            {stats.pendingApps}
          </div>
          <a href="/admin/applications" style={{ color: '#ff5500', fontSize: 13, textDecoration: 'none', marginTop: 8, display: 'inline-block' }}>
            Review →
          </a>
        </div>

        <div style={card}>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.06em' }}>
            Deals Today
          </div>
          <div style={{ fontSize: 40, fontWeight: 900 }}>{stats.dealsToday}</div>
        </div>

        <div style={card}>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '.06em' }}>
            Active Wants
          </div>
          <div style={{ fontSize: 40, fontWeight: 900 }}>{stats.activeWants}</div>
        </div>
      </div>
    </div>
  )
}
