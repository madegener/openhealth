import Link from 'next/link'
import { DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page'

export default function NotFound() {
  return <DocsPage full footer={{ enabled: false }}>
    <DocsTitle>Page not found</DocsTitle>
    <p>Search the documentation or <Link className="underline" href="/">return to the overview</Link>.</p>
  </DocsPage>
}
