import { notFound } from 'next/navigation'
import { DocsPage, DocsTitle, DocsDescription, DocsBody } from 'fumadocs-ui/layouts/docs/page'
import mdx from 'fumadocs-ui/mdx'
import { source, origin } from '@/lib/source'
import { sections } from '@/lib/reference'
import { Reference, OperationPage } from '@/components/reference'
import { Home, Notice, Kit } from '@/components/home'

type Props = { params: Promise<{ slug?: string[] }> }

export function generateStaticParams() {
  return source.getPages().map(page => ({ slug: page.slugs }))
}

export async function generateMetadata({ params }: Props) {
  const page = source.getPage((await params).slug)
  if (!page) notFound()
  return { title: page.data.title, description: page.data.description, alternates: { canonical: origin + page.url } }
}

export default async function Page({ params }: Props) {
  const page = source.getPage((await params).slug)
  if (!page) notFound()
  if (page.type === 'api') {
    const toc = sections.map(title => ({ title, url: '#' + title.toLowerCase(), depth: 2 }))
    return <DocsPage toc={toc}>
      <Notice />
      <DocsTitle>{page.data.title}</DocsTitle>
      <OperationPage op={page.data.operation} />
    </DocsPage>
  }
  const Body = page.data.body
  const content = <Body components={{ ...mdx, Home, Kit, Reference }} />
  if (page.url === '/') return <DocsPage full className="landing" breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
    {content}
  </DocsPage>
  return <DocsPage toc={(await page.data.load()).toc}>
    <Notice />
    <DocsTitle>{page.data.title}</DocsTitle>
    <DocsDescription>{page.data.description}</DocsDescription>
    <DocsBody>{content}</DocsBody>
  </DocsPage>
}
