import { loader, type StaticSource, type PageData, type MetaData } from 'fumadocs-core/source'
import { lucideIconsPlugin } from 'fumadocs-core/source/plugins/lucide-icons'
import { defineDocs } from 'fumadocs-mdx/macro'
import { groups, operations, operationURL, type Operation } from './reference'

const docs = defineDocs({ dir: 'content/docs' })
const api: StaticSource<{ pageData: PageData & { operation: Operation }, metaData: MetaData }> = { files: [] }

for (const group of groups) {
  const members = operations.filter(op => op.group === group.id)
  api.files.push({
    type: 'meta', path: 'api/reference/' + group.id + '/meta.json',
    data: { title: group.title, pages: members.map(op => op.slug) },
  })
  for (const op of members) {
    api.files.push({
      type: 'page', path: operationURL(op).slice(1,-1) + '.mdx',
      data: {
        title: op.title, description: op.method + ' ' + op.endpoint, operation: op,
        structuredData: {
          headings: [],
          contents: [op.slug, op.description, ...op.permissions, ...op.parameters.map(p => p.name)]
            .filter(Boolean).map(content => ({ heading: undefined, content })),
        },
      },
    })
  }
}

export const source = loader({
  baseUrl: '/',
  source: { guide: docs.toFumadocsSource(), api },
  plugins: [lucideIconsPlugin()],
  url: slugs => slugs.length ? '/' + slugs.join('/') + '/' : '/',
})

export const origin = 'https://docs.openhealth.whatifthis.works'

