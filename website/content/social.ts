import type { Metadata } from 'next'
import { cards } from './cards.mjs'

export function pageMetadata(
  key: keyof typeof cards,
  { title, description }: { title: string; description: string },
): Metadata {
  const path = key === 'openhealth' ? '/' : `/${key}/`
  const { headline, scene } = cards[key]
  const image = {
    url: `/og/${key}.jpg`,
    width: 1200,
    height: 630,
    type: 'image/jpeg',
    alt: `„${headline.join(' ')}“ – ${scene}`,
  }
  const share = {
    title: path === '/' ? title : `${title} · OpenHealth`,
    description,
    images: [image],
  }
  return {
    title: share.title,
    description,
    alternates: { canonical: path },
    openGraph: { ...share, type: 'website', siteName: 'OpenHealth', locale: 'de_DE', url: path },
    twitter: { ...share, card: 'summary_large_image' },
  }
}
