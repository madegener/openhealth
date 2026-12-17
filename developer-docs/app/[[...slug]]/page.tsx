import { flattenTree } from 'fumadocs-core/page-tree'
import { notFound } from 'next/navigation'
import { DocsPage, DocsTitle, DocsDescription, DocsBody } from 'fumadocs-ui/layouts/docs/page'
import mdx from 'fumadocs-ui/mdx'
import { source, origin } from '@/lib/source'
import { sections } from '@/lib/reference'
import { Reference, OperationPage } from '@/components/reference'
import { GuideSections } from '@/components/guide-sections'
import { Home, Notice, Kit } from '@/components/home'

type Props = { params: Promise<{ slug?: string[] }> }

function certificationFooter(url: string) {
  const chapters = flattenTree(source.getPageTree().children).filter(item => item.url.startsWith('/germany/'))
  const index = chapters.findIndex(item => item.url === url)
  return { items: { previous: chapters[index - 1], next: chapters[index + 1] } }
}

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
  const german = page.slugs[0] === 'germany'
  const content = <Body components={{ ...mdx, Home, Kit, Reference, GuideSections, ...(german && { h2: 'h2' as const }) }} />
  if (page.url === '/') return <DocsPage full className="landing" breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
    {content}
  </DocsPage>
  return <DocsPage lang={german ? 'de' : 'en'} toc={(await page.data.load()).toc}
    footer={german ? certificationFooter(page.url) : undefined}
    tableOfContent={{ enabled: !german }} tableOfContentPopover={{ enabled: !german }}>
    <Notice german={german} />
    <DocsTitle>{page.data.title}</DocsTitle>
    <DocsDescription>{page.data.description}</DocsDescription>
    <DocsBody>{content}</DocsBody>
  </DocsPage>
}
