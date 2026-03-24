// ✅ FIX LOW-03: Reusable page-level loading state
export function PageLoader({ msg = 'Loading…' }) {
  return (
    <div style={{
      minHeight: '80vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg)', gap: 16,
    }}>
      <div style={{ display: 'flex', gap: 8 }}>
        {[0, 1, 2].map(i => (
          <div key={i} style={{
            width: 8, height: 8, borderRadius: '50%',
            background: 'var(--accent)',
            animation: `ping 1.2s ease ${i * 0.2}s infinite`,
          }} />
        ))}
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 14 }}>{msg}</p>
    </div>
  )
}
