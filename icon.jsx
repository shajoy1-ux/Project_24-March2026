/**
 * app/icon.jsx
 *
 * Next.js metadata API favicon generation.
 * Creates a 32×32 orange square favicon with a white "w".
 * Auto-served at /favicon.ico by Next.js.
 */
import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const size    = { width: 32, height: 32 }
export const contentType = 'image/png'

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#FF5500',
          borderRadius: 6,
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <span
          style={{
            fontSize: 22,
            fontWeight: 900,
            color: '#ffffff',
            lineHeight: 1,
          }}
        >
          w
        </span>
      </div>
    ),
    { ...size }
  )
}
