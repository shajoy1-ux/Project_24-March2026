/**
 * app/admin/applications/page.jsx — Server Component
 * Lists all pending seller applications with Approve / Reject buttons.
 * Buttons hit the API routes which handle DB updates and emails.
 */
import { supabaseAdmin } from '@/lib/supabaseServer'

async function getPendingApplications() {
  const db = supabaseAdmin()
  if (!db) return []

  const { data, error } = await db
    .from('seller_applications')
    .select(`
      id, status, created_at,
      full_name, phone, areas, categories,
      id_document_url, gst_url, shop_photo_url,
      user_id,
      users ( email )
    `)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })

  if (error) {
    console.error('[admin/applications] fetch error:', error.message)
    return []
  }

  return data || []
}

const badge = (color) => ({
  display: 'inline-block',
  background: color,
  color: '#fff',
  borderRadius: 6,
  padding: '2px 10px',
  fontSize: 12,
  fontWeight: 700,
})

const btn = (bg) => ({
  background: bg,
  color: '#fff',
  border: 'none',
  borderRadius: 8,
  padding: '8px 18px',
  fontWeight: 700,
  fontSize: 13,
  cursor: 'pointer',
})

export default async function ApplicationsPage() {
  const apps = await getPendingApplications()

  return (
    <div>
      <h1 style={{ fontWeight: 900, fontSize: 26, marginBottom: 6 }}>Seller Applications</h1>
      <p style={{ color: 'var(--muted)', marginBottom: 28 }}>
        {apps.length} pending {apps.length === 1 ? 'application' : 'applications'}
      </p>

      {apps.length === 0 && (
        <div style={{ color: 'var(--muted)', textAlign: 'center', padding: '60px 0', fontSize: 15 }}>
          🎉 All clear — no pending applications
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {apps.map((app) => (
          <ApplicationCard key={app.id} app={app} />
        ))}
      </div>
    </div>
  )
}

function ApplicationCard({ app }) {
  const email = app.users?.email || '—'

  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 14,
      padding: 24,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 17 }}>{app.full_name}</div>
          <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 2 }}>{email} · {app.phone}</div>
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(app.areas || []).map((a) => (
              <span key={a} style={badge('#2563eb')}>{a}</span>
            ))}
            {(app.categories || []).map((c) => (
              <span key={c} style={badge('#7c3aed')}>{c}</span>
            ))}
          </div>
          <div style={{ marginTop: 10, display: 'flex', gap: 14, fontSize: 12, color: 'var(--muted)' }}>
            {app.id_document_url && <span>✅ ID doc</span>}
            {app.gst_url         && <span>✅ GST doc</span>}
            {app.shop_photo_url  && <span>✅ Shop photo</span>}
          </div>
        </div>

        {/* Action buttons — POST to API routes via native form */}
        <div style={{ display: 'flex', gap: 10 }}>
          <form action="/api/admin/approve-seller" method="POST" style={{ display: 'inline' }}>
            <input type="hidden" name="applicationId" value={app.id} />
            <input type="hidden" name="userId" value={app.user_id} />
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="fullName" value={app.full_name} />
            <button type="submit" style={btn('#22c55e')}>✓ Approve</button>
          </form>
          <form action="/api/admin/reject-seller" method="POST" style={{ display: 'inline' }}>
            <input type="hidden" name="applicationId" value={app.id} />
            <input type="hidden" name="userId" value={app.user_id} />
            <input type="hidden" name="email" value={email} />
            <input type="hidden" name="fullName" value={app.full_name} />
            <button type="submit" style={btn('#ef4444')}>✗ Reject</button>
          </form>
        </div>
      </div>

      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 12 }}>
        Submitted: {new Date(app.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
      </div>
    </div>
  )
}
