/**
 * app/opengraph-image.jsx
 *
 * Next.js built-in Open Graph image generation using ImageResponse.
 * Automatically served at /opengraph-image and picked up by layout metadata.
 *
 * Dimensions: 1200×630 (standard OG)
 * Design: dark bg (#0C0C0E), wantd.in brand, orange accent (#FF5500)
 */
import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const alt     = 'wantd.in — Tell us what you want. Get competing offers.'
export const size    = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0C0C0E',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Background glow */}
        <div
          style={{
            position: 'absolute',
            top: -120,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 700,
            height: 700,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,85,0,0.18) 0%, transparent 70%)',
          }}
        />

        {/* Logo */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            marginBottom: 28,
          }}
        >
          <span
            style={{
              fontSize: 88,
              fontWeight: 900,
              color: '#FF5500',
              letterSpacing: '-3px',
            }}
          >
            wantd
          </span>
          <span
            style={{
              fontSize: 88,
              fontWeight: 900,
              color: '#ffffff',
              letterSpacing: '-3px',
            }}
          >
            .in
          </span>
        </div>

        {/* Tagline */}
        <div
          style={{
            fontSize: 32,
            color: '#a1a1a3',
            fontWeight: 500,
            textAlign: 'center',
            maxWidth: 700,
            lineHeight: 1.4,
          }}
        >
          Tell us what you want.
          <br />
          <span style={{ color: '#ffffff', fontWeight: 700 }}>Get competing offers.</span>
        </div>

        {/* Pill badges */}
        <div
          style={{
            display: 'flex',
            gap: 14,
            marginTop: 48,
          }}
        >
          {['📱 Phones', '💻 Laptops', '🎮 Consoles', '⌚ Wearables'].map((label) => (
            <div
              key={label}
              style={{
                background: '#1a1a1c',
                border: '1px solid #2a2a2c',
                borderRadius: 100,
                padding: '10px 22px',
                fontSize: 20,
                color: '#e5e5e5',
                fontWeight: 600,
              }}
            >
              {label}
            </div>
          ))}
        </div>

        {/* Footer: Bangalore only */}
        <div
          style={{
            position: 'absolute',
            bottom: 36,
            fontSize: 18,
            color: '#555',
            fontWeight: 500,
          }}
        >
          🏙️ Bangalore, India · Verified Sellers Only
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
