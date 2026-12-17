import { defineConfig } from 'fumadocs-mdx/config'
import type { Element, Root } from 'hast'

// Preserve the header text on each cell when the mobile layout stacks rows.
// The real column headings remain in the accessibility tree.
function labelCells(table: Element) {
  const elements = (node: Element) => node.children.filter((child): child is Element => child.type === 'element')
  const labels: string[] = []
  for (const part of elements(table)) {
    for (const row of elements(part)) {
      for (const [index, cell] of elements(row).entries()) {
        if (cell.tagName === 'th') {
          cell.properties.scope = 'col'
          labels[index] = cell.children.map(child => child.type === 'text' ? child.value : '').join('')
        } else if (labels[index]) {
          cell.properties['data-label'] = labels[index]
        }
      }
    }
  }
}

// Keep plain Markdown for search and the handbook. Fold only the final HTML.
function foldGermanSections() {
  return (tree: Root, file: { path: string }) => {
    if (!file.path.replaceAll('\\', '/').includes('/germany/')) return
    const children = tree.children
    tree.children = []
    let section: Element | undefined
    for (const node of children) {
      if (node.type === 'element' && node.tagName === 'table') labelCells(node)
      if (node.type === 'element' && node.tagName === 'h2') {
        if (!section) {
          tree.children.push({ type: 'mdxJsxFlowElement', name: 'GuideSections', attributes: [], children: [] })
        }
        section = {
          type: 'element', tagName: 'details', properties: { className: ['guide-section'] },
          children: [{ type: 'element', tagName: 'summary', properties: {}, children: [node] }],
        }
        tree.children.push(section)
      } else if (section && node.type !== 'doctype' && node.type !== 'mdxjsEsm') {
        section.children.push(node)
      } else {
        tree.children.push(node)
      }
    }
  }
}

export default defineConfig({
  mdxOptions: { rehypePlugins: defaults => [...defaults, foldGermanSections] },
})
