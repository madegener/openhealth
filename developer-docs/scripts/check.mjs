import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { germanyHandbook } from './germany.mjs'

const read = file => readFileSync(file, 'utf8')
const release = JSON.parse(read('.generated/release.json'))
const { operations } = JSON.parse(read('.generated/reference.json'))
const base = 'https://docs.openhealth.whatifthis.works'
const sitemap = read('out/sitemap.xml')
const paths = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([,url]) => {
  assert.ok(url.startsWith(base + '/'))
  return new URL(url).pathname
})
const pages = new Map()
const search = read('out/search.json')
assert.equal(JSON.parse(search).type, 'advanced')
assert.ok(search.includes('probe.json'))
for (const path of paths) {
  assert.ok(path.endsWith('/') && !pages.has(path), 'Invalid or duplicate URL ' + path)
  const html = read('out' + path + 'index.html')
  assert.ok(html.includes('rel="canonical" href="' + base + path + '"'), 'Canonical mismatch ' + path)
  const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1]
  assert.ok(article?.includes('<h1') && article.includes('Use synthetic data only'), 'Missing static article ' + path)
  assert.ok(html.includes('lang="en"'))
  pages.set(path, html)
}
const guides = readdirSync('content/docs', { recursive: true }).filter(file => file.endsWith('.mdx'))
assert.equal(paths.length, guides.length + operations.length)
const reservations = operations.filter(op => op.group === 'reservations')
assert.equal(reservations.length, 5)
const guide = pages.get('/modules/reservations/')
for (const op of reservations) {
  assert.ok(guide.includes('/api/reference/reservations/' + op.slug + '/'), op.slug)
}
assert.ok(guide.includes('/api/reference/pilot/createModuleEntry/'))
const command = reservations.find(op => op.slug === 'changeReservation')
const [signup, change] = command.body.content['application/json'].schema.oneOf
assert.deepEqual(signup.properties.action.enum, ['book', 'wait'])
assert.deepEqual(change.properties.action.enum, ['cancel', 'promote'])
assert.ok(change.required.includes('previous'))
assert.ok(command.parameters.some(p => p.name === 'Idempotency-Key'))
const copies = operations.filter(op => op.group === 'portfolio')
const handover = pages.get('/api/portfolio/')
assert.equal(copies.length, 3)
for (const op of copies) {
  assert.ok(handover.includes('/api/reference/portfolio/' + op.slug + '/'), op.slug)
  assert.ok(op.permissions.includes('core.export.run'))
  assert.ok(pages.get('/api/reference/portfolio/' + op.slug + '/').includes('href="/api/portfolio/"'))
}
const issuing = copies.find(op => op.slug === 'issuePortfolioCopy')
const confirmations = issuing.body.content['application/json'].schema
for (const name of ['identityChecked', 'thirdPartyChecked', 'storageChecked']) {
  assert.ok(confirmations.required.includes(name) && confirmations.properties[name].const === true)
}
assert.deepEqual(issuing.responses['200'].content['application/json'].schema.required, ['key', 'data', 'signature'])
assert.ok(handover.includes('openhealth-delivery-v1') && handover.includes('openhealth-receipt-v1'))
const network = operations.filter(op => op.group === 'network')
const exercise = pages.get('/api/network/')
assert.equal(network.length, 3)
assert.ok(exercise.includes('testpraxis.html') && exercise.includes('Einladung-West.json'))
assert.ok(exercise.includes('openhealth-question-v1') && exercise.includes('openhealth-answer-v1'))
assert.ok(search.includes('"page_id":"/api/network"'))
assert.deepEqual(operations.filter(op => !op.requiresSession).map(op => op.slug), ['deliverAppointmentQuestion'])
for (const op of network) {
  const route = '/api/reference/network/' + op.slug + '/'
  assert.ok(exercise.includes(route), route)
  const html = pages.get(route)
  assert.ok(html.includes('href="/api/network/"'))
  assert.equal(html.includes('X-OpenHealth-Session'), op.requiresSession)
  if (op.requiresSession) {
    assert.deepEqual([...op.permissions].sort(), ['core.calendar.read', 'core.patients.read', 'core.records.read', 'core.records.write'])
  } else {
    assert.ok(html.includes('without a staff session'))
    assert.deepEqual(op.permissions, [])
    const upload = op.body.content['application/json'].schema
    assert.deepEqual(upload.required, ['file'])
    assert.equal(upload.additionalProperties, false)
    assert.equal(upload.properties.file.properties.format.const, 'openhealth-question-v1')
    assert.equal(op.responses['200'].content['application/json'].schema.properties.file.properties.format.const, 'openhealth-answer-v1')
  }
}
const commands = network.find(op => op.slug === 'manageAppointmentQuestions').body.content['application/json'].schema.oneOf
const actions = new Map(commands.map(c => [c.properties.action.const, c]))
assert.deepEqual([...actions.keys()].sort(), ['answer','download','import','invite','note','withdraw'])
for (const name of ['invite','import','answer','withdraw','note']) {
  const field = name === 'note' ? 'reviewed' : 'confirmed'
  const action = actions.get(name)
  assert.ok(action.required.includes(field) && action.properties[field].const === true)
}
assert.ok(actions.get('note').required.includes('content'))
for (const op of operations) {
  const path = '/api/reference/' + op.group + '/' + op.slug + '/'
  const html = pages.get(path)
  assert.ok(html?.includes(op.endpoint) && html.includes(op.method), path)
  assert.ok(search.includes(op.slug) && search.includes(op.endpoint), 'Search missing ' + op.slug)
  assert.ok(Object.keys(op.responses).some(status => status.startsWith('2')))
  assert.ok(Object.keys(op.responses).some(status => status === 'default' || status.startsWith('4')))
}
const worksheet = 'germany-certification.md'
const checklist = read('out/downloads/' + worksheet)
const checks = [...checklist.matchAll(/^- \[ \] \*\*([A-Z]\d+)\*\*/gm)].map(([, id]) => id)
assert.equal(checklist, germanyHandbook(release.version), 'Stale or modified handbook')
assert.equal(checks.length, 42)
assert.equal(new Set(checks).size, checks.length)
assert.deepEqual([...checklist.matchAll(/^\| ([A-Z]\d+) \| Open \|/gm)].map(([, id]) => id), checks)
assert.doesNotMatch(checklist, /^---$|<a href=|^- \[x\]|\]\(\//im)
for (const [, id] of checklist.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(checklist.includes('id="' + id + '"'), id)
const germany = pages.get('/germany/')
assert.ok(germany.includes('href="/downloads/' + worksheet + '"') && search.includes('Heilmittel'))
assert.equal(germany.match(/type="checkbox"/g)?.length, checks.length)
for (const slug of JSON.parse(read('content/docs/germany/meta.json')).pages) {
  if (slug === 'index') continue
  const path = '/germany/' + slug + '/'
  assert.ok(pages.has(path) && germany.includes('href="' + path + '"'), path)
  assert.ok(search.includes('"page_id":' + JSON.stringify(path.slice(0, -1))), 'Missing search page ' + path)
}
const officialOrigins = new Set([
  'https://www.gesetze-im-internet.de', 'https://www.bfarm.de', 'https://www.g-ba.de',
  'https://www.gkv-datenaustausch.de', 'https://www.gkv-spitzenverband.de',
  'https://www.ina.gematik.de', 'https://fachportal.gematik.de',
  'https://www.kbv.de', 'https://update.kbv.de', 'https://eur-lex.europa.eu',
  'https://health.ec.europa.eu', 'https://digital-strategy.ec.europa.eu', 'https://www.iso.org',
  'https://gemspec.gematik.de', 'https://www.bundesfinanzministerium.de',
])
let links = 0
for (const [path, html] of pages) {
  for (const [,tag,value] of html.matchAll(/<(a|img|script|link)\b[^>]*?\s(?:href|src)="([^"]*)"/g)) {
    const url = new URL(value, base + path)
    if (url.origin !== base) {
      if (tag === 'a' && url.origin === 'https://openhealth.whatifthis.works') {
        if (path === '/modules/reservations/' && url.pathname === '/beispiele/studio.json') continue
        if (path === '/start/offline/') {
          if (url.pathname === '/funktionen/' && url.hash === '#praxiswechsel') continue
          if (/^\/beispiele\/(manifest|probe)\.json$/.test(url.pathname)) continue
          if (/^\/openhealth-(praxiswechsel|home|haushalt|entlassung|landesmodule|sdk)-[\d.]+-alpha\.\d+\.zip$/.test(url.pathname)) continue
        }
      }
      if (path.startsWith('/germany/') && tag === 'a' && officialOrigins.has(url.origin)) continue
      assert.ok(url.origin === 'http://127.0.0.1:5174' || url.origin === 'http://127.0.0.1:5173', value)
      continue
    }
    const target = decodeURIComponent(url.pathname)
    if (pages.has(target)) {
      if (url.hash) assert.ok(pages.get(target).includes('id="' + decodeURIComponent(url.hash.slice(1)) + '"'), path + ' → ' + value)
    } else {
      assert.ok(!target.endsWith('/') && existsSync('out' + target), path + ' → ' + target)
    }
    links++
  }
}
for (const entry of readdirSync('out', { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue
  const path = join(entry.parentPath, entry.name)
  assert.ok(entry.isFile() && (path === 'out/downloads/' + worksheet || /\.(html|txt|css|js|woff2|svg|json|xml|zip)$/.test(path)), path)
  assert.doesNotMatch(path, /(?:^|\/)(?:\.|backups\/|node_modules\/|output\/)/)
  if (path.endsWith('.json')) assert.equal(path, 'out/search.json')
}
assert.deepEqual(readdirSync('out/downloads').sort(), [release.archive, worksheet].sort())
console.log(checks.length, 'German certification checks with matching evidence rows')
console.log(pages.size, 'static articles,', links, 'local links and assets,', operations.length, 'indexed operations')

const archive = resolve('out/downloads', release.archive)
const hash = createHash('sha256').update(readFileSync(archive)).digest('hex')
assert.equal(hash, release.sha256)
assert.ok(pages.get('/modules/quickstart/').includes(hash))
const cwd = mkdtempSync(join(tmpdir(), 'openhealth-tutorial-'))
try {
  const files = execFileSync('unzip', ['-Z1', archive], {encoding:'utf8'}).trim().split('\n')
  for (const name of files) {
    assert.doesNotMatch(name, /(^\/|\\|(?:^|\/)\.|\.(key|pem|dump|identity|secret)$)/)
  }
  execFileSync('unzip', ['-q', archive], { cwd })
  const run = (...args) => JSON.parse(execFileSync(process.execPath, ['sdk.cjs', ...args], { cwd, encoding:'utf8' }))
  const diagnosis = run('diagnose')
  run('new', 'equipment', 'Equipment checkout')
  assert.equal(run('check', 'equipment').sdk, release.version)
  const probe = () => run('probe','equipment').checks.map(c => c.result)
  const expected = ['accepted','accepted','rejected','rejected']
  assert.deepEqual(probe(), expected)
  const file = join(cwd,'equipment/probe.json')
  const original = read(file)
  const broken = JSON.parse(original)
  assert.equal(broken.entries[0].values.teile, 12)
  broken.entries[0].values.teile = 0
  writeFileSync(file, JSON.stringify(broken))
  const failure = spawnSync(process.execPath, ['sdk.cjs','probe','equipment'], { cwd, encoding:'utf8' })
  assert.equal(failure.status, 1)
  assert.match(failure.stderr, /entries\[0\]/)
  writeFileSync(file, original)
  assert.deepEqual(probe(), expected)
  const example = run('probe','beispiele/sprachwerkstatt')
  assert.deepEqual(example.checks.map(c => c.result), ['accepted','accepted','accepted','rejected','rejected','rejected'])
  const group = run('probe', 'beispiele/gruppenangebot')
  assert.deepEqual(group, diagnosis.reservations)
  assert.equal(group.exercises, 2)
  assert.deepEqual(group.steps.map(s => [s.minute, s.booked, s.waiting]), [[0,6,1],[2,6,1],[3,5,1],[10,6,0]])
  assert.equal(group.steps[0].checks.length, 2)
  for (const order of group.steps[0].checks) {
    assert.deepEqual(order.map(row => row.result), ['Gebucht', 'Warteliste'])
  }
  console.log('SDK', release.version, 'passed the tutorial, deliberate failure, repair, reservations and Academy exercises')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}

