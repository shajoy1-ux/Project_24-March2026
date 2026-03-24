'use client'
// ✅ FIX LOW-01: Accessible Modal with proper ARIA, focus trap, and keyboard handling
import { useEffect, useRef } from 'react'

export function AccessibleModal({ open, onClose, children, maxWidth = 520, title = 'Dialog' }) {
  const overlayRef = useRef(null)
  const firstFocusRef = useRef(null)

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    // Focus first focusable element inside modal
    setTimeout(() => {
      const el = overlayRef.current?.querySelector(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      el?.focus()
    }, 50)
    return () => { document.body.style.overflow = '' }
  }, [open])

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') onClose?.()
    // Basic focus trap
    if (e.key === 'Tab') {
      const focusable = overlayRef.current?.querySelectorAll(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      if (!focusable?.length) return
      const first = focusable[0]
      const last  = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus()
      }
    }
  }

  if (!open) return null

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={handleKeyDown}
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)',
        backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center',
        justifyContent: 'center', zIndex: 5000, padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#1a1a1c', borderRadius: 20, padding: 28,
          width: '100%', maxWidth, maxHeight: '88vh', overflowY: 'auto',
          boxShadow: '0 32px 80px rgba(0,0,0,0.7)',
          animation: 'fadeUp .25s ease', border: '1px solid #272729',
        }}
      >
        {children}
      </div>
    </div>
  )
}
