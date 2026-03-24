import { Suspense } from 'react'
import { MyBidsClient } from './MyBidsClient'
import { PageLoader } from '@/components/ui/PageLoader'

export const metadata = {
  title: 'My Bids — wantd.in',
  robots: { index: false, follow: false },
}

export default function MyBidsPage() {
  return (
    <Suspense fallback={<PageLoader msg="Loading your bids…" />}>
      <MyBidsClient />
    </Suspense>
  )
}
