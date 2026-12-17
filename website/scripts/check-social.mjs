import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { basename, sep } from 'node:path'

const origin = new URL(process.env.OPENHEALTH_SITE_URL?.trim() || 'https://openhealth.whatifthis.works').origin
const pagesDir = new URL('../.next/server/app/', import.meta.url)
const assets = new URL('../public/', import.meta.url)
const pages = readdirSync(new URL('../app/', import.meta.url), { recursive: true })
  .filter(file => basename(file) === 'page.tsx' && !file.startsWith('admin' + sep))
assert.ok(pages.includes('page.tsx'), 'Startseite fehlt')
const images = new Set()

// Read the JPEG start-of-frame segment, independently of the HTML tags.
function dimensions(data, path) {
  assert.equal(data.readUInt16BE(0), 0xffd8, path)
  for (let i = 2; i + 9 < data.length; i += 2 + data.readUInt16BE(i + 2)) {
    const marker = data.readUInt16BE(i)
    if ([0xffc0, 0xffc1, 0xffc2].includes(marker)) return [data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)]
    if (marker === 0xffda) break
  }
  assert.fail('JPEG-Abmessungen fehlen in ' + path)
}

for (const file of pages) {
  const route = '/' + file.replaceAll(sep, '/').replace(/page\.tsx$/, '')
  const head = readFileSync(new URL((route.slice(1, -1) || 'index') + '.html', pagesDir), 'utf8').split('</head>', 1)[0]
  // Next emits double-quoted attributes. Ignore attribute order and the serialized React payload.
  const tags = Array.from(head.matchAll(/<(?:meta|link)\b[^>]*>/g), ([tag]) =>
    Object.fromEntries(Array.from(tag.matchAll(/([\w-]+)="([^"]*)"/g), ([, key, value]) => [key, value])))
  function field(key) {
    const attr = key === 'canonical' ? 'rel' : key.startsWith('og:') ? 'property' : 'name'
    const found = tags.filter(tag => tag[attr] === key)
    assert.equal(found.length, 1, route + ' · ' + key)
    const value = found[0][key === 'canonical' ? 'href' : 'content']
    assert.ok(value?.trim(), route + ' · ' + key + ' ist leer')
    return value
  }

  assert.equal(field('canonical'), origin + route)
  assert.equal(field('og:url'), origin + route)
  assert.equal(field('og:locale'), 'de_DE', route)
  assert.equal(field('og:type'), 'website', route)
  assert.equal(field('og:site_name'), 'OpenHealth', route)
  assert.equal(field('og:image:type'), 'image/jpeg', route)
  assert.equal(field('og:description'), field('description'), route)
  assert.equal(field('og:title'), head.match(/<title>(.*?)<\/title>/)?.[1], route)
  for (const key of ['title', 'description', 'image', 'image:alt']) {
    assert.equal(field('twitter:' + key), field('og:' + key), route)
  }
  assert.equal(field('twitter:card'), 'summary_large_image', route)
  const pathname = '/og/' + (route === '/' ? 'openhealth' : route.slice(1, -1)) + '.jpg'
  assert.equal(field('og:image'), origin + pathname, route)
  const data = readFileSync(new URL('.' + pathname, assets))
  assert.deepEqual(dimensions(data, pathname), [1200, 630], route + ' · ' + pathname)
  assert.equal(field('og:image:width'), '1200', route)
  assert.equal(field('og:image:height'), '630', route)
  const hash = createHash('sha256').update(data).digest('hex')
  assert.ok(!images.has(hash), route + ' · Doppeltes Vorschaubild ' + pathname)
  images.add(hash)
}
console.log('Social-Metadaten und Vorschaubilder für ' + pages.length + ' Seiten geprüft.')
