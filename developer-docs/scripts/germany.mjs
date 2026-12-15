import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = file => readFileSync('content/docs/germany/' + file, 'utf8')

// The site and the editable handbook share both the questions and the evidence matrix.
export function germanyHandbook(version) {
  const { pages } = JSON.parse(read('meta.json'))
  const evidence = new Map()
  const chapters = new Map()
  for (const slug of pages) {
    const source = read(slug + '.mdx')
    const title = source.match(/^title: (.+)$/m)[1]
    const body = source.replace(/^---\n[\s\S]*?\n---\n/, '')
      .replace(/^<a href="\/downloads\/germany-certification\.md".*<\/a>\n*/gm, '')
      .replace(/\]\(\/germany\/(?:([\w-]+)\/)?\)/g, (_, key) => '](#' + (key || 'index') + ')')
      .replaceAll('](/api/', '](https://docs.openhealth.whatifthis.works/api/')
      .replace(/^## /gm, '### ').trim()
    chapters.set(slug, '<a id="' + slug + '"></a>\n\n## ' + title + '\n\n' + body)
    for (const [, id, when, lead, proof] of body.matchAll(/^\| ([A-Z]\d+) \| ([^|\n]+) \| ([^|\n]+) \| ([^|\n]+) \|$/gm)) {
      assert.ok(!evidence.has(id), 'Duplicate evidence row ' + id)
      evidence.set(id, { when, lead, proof })
    }
  }

  const checklist = chapters.get('index')
  assert.ok(checklist.includes('OpenHealth ' + version), 'Review the German pilot scope for this release')
  const ids = [...checklist.matchAll(/^- \[ \] \*\*([A-Z]\d+)\*\*/gm)].map(([, id]) => id)
  assert.deepEqual([...evidence.keys()].sort(), ids.slice().sort(), 'Each checklist item needs one evidence row')
  const log = [
    '<a id="evidence-log"></a>',
    '',
    '## Private evidence log',
    '',
    'Save a private copy. Suggested roles and evidence are planning notes. All decisions start open.',
    '',
    'Site and release ________  Scope and exclusions ________  Decision owner ________',
    '',
    '| ID | Status | Lead / reviewer | Review point / due | Expected evidence and rationale | Source and version | Reference / review date | Expiry / next review |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...ids.map(id => {
      const { when, lead, proof } = evidence.get(id)
      return '| ' + id + ' | Open | ' + lead + ' / ___ | ' + when + ' | ' + proof + ' | | | |'
    }),
    '',
    'Decision and limits ________  Signed by ________  Date ________  Stop criteria and rollback reference ________',
  ]
  chapters.delete('index')
  const contents = 'Start with the [physiotherapy pilot](#physiotherapy), then use the [checklist](#index) and [private evidence log](#evidence-log).'
  return ['# OpenHealth certification in Germany', contents, checklist, log.join('\n'), ...chapters.values()].join('\n\n') + '\n'
}
