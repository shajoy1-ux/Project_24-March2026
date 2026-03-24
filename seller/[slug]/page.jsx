import { SellerProfileClient } from './SellerProfileClient'
import { SELLERS } from '@/lib/data'

export function generateStaticParams() {
  return SELLERS.map((s) => ({ slug: String(s.id) }))
}

export async function generateMetadata({ params }) {
  const seller = SELLERS.find((s) => String(s.id) === params.slug)
  if (!seller) return { title: 'Seller not found — wantd.in' }
  return {
    title: `${seller.name} — Verified Seller on wantd.in`,
    description: `${seller.name} is a verified electronics seller in ${seller.area}, Bangalore. Rating: ${seller.rating}/5 · ${seller.sales} completed sales.`,
  }
}

export default function SellerPage({ params }) {
  return <SellerProfileClient slug={params.slug} />
}
