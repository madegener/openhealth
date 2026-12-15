import { origin, source } from '@/lib/source'

export const dynamic = 'force-static'
export default function sitemap() {
  return source.getPages().map(page => ({ url: origin + (page.url.endsWith('/') ? page.url : page.url + '/') }))
}
