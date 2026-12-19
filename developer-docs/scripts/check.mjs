import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { germanyFiles, prescriptionCases } from './germany.mjs'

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
  const german = path.startsWith('/germany/')
  assert.ok(article?.includes('<h1') && article.includes(german ? 'Nur synthetische Daten' : 'Use synthetic data only'), 'Missing static article ' + path)
  if (german) {
    assert.match(html, /<article\b[^>]*lang="de"/)
    const sections = article.match(/<details class="guide-section"><summary><h2 id="/g)
    assert.ok(sections && sections.length === article.match(/<h2\b/g)?.length, 'Unfolded section ' + path)
    assert.equal(article.match(/<td\b/g)?.length, article.match(/<td\b[^>]*data-label="[^"]+"/g)?.length, path)
    assert.doesNotMatch(article, /Use synthetic data only|Download the|Private evidence log|Physiotherapy pilot|Build your first module|Follow a request/)
  }
  assert.ok(html.includes('lang="en"'))
  pages.set(path, html)
}
const guides = readdirSync('content/docs', { recursive: true }).filter(file => file.endsWith('.mdx'))
assert.equal(paths.length, guides.length + operations.length)
const overviewSources = new Set([
  'https://www.kbv.de/infothek/ita/zertifizierung',
  'https://update.kbv.de/ita-update/Allgemein/KBV_ITA_RLEX_Zert.pdf',
  'https://openhealth.whatifthis.works/vergleich/',
])
for (const [path, sections] of [
  ['/requirements/', ['kbv-alignment', 'competition']],
  ['/tech-stack/', ['frontend', 'backend', 'module-structure', 'react-forms']],
]) {
  assert.ok(pages.get('/').includes('href="' + path + '"'), 'Missing home link ' + path)
  assert.ok(search.includes('"page_id":' + JSON.stringify(path.slice(0, -1))), 'Missing search page ' + path)
  for (const id of sections) assert.ok(pages.get(path)?.includes('id="' + id + '"'), path + '#' + id)
}
const interfaces = JSON.parse(read('out/downloads/interfaces.json'))
const ids = ['bmp', 'gdt', 'ldt', 'kvdt', 'heilmittel', 'fhir', 'dicom']
const packagePage = pages.get('/interfaces/')
assert.ok(packagePage && pages.get('/').includes('href="/interfaces/"'))
assert.ok(packagePage.includes('href="/downloads/interfaces.json"'))
assert.equal(interfaces.format, 'openhealth-interfaces/1')
assert.equal(interfaces.synthetic, true)
assert.deepEqual(interfaces.packages.map(p => p.name), ids.map(id => '@openhealth/' + id))
const interfaceFiles = ['interfaces.json']
const interfaceLinks = new Set(['https://github.com/whatifthisworks/openhealth/actions/workflows/interfaces.yml'])
for (const [index, pkg] of interfaces.packages.entries()) {
  const id = ids[index]
  const manifest = JSON.parse(read('../packages/' + id + '/package.json'))
  assert.ok(search.includes(pkg.name), 'Missing from search ' + pkg.name)
  assert.equal(pkg.version, manifest.version)
  assert.equal(pkg.archive, 'openhealth-' + id + '-' + manifest.version + '.tgz')
  assert.equal(pkg.status, 'passed')
  assert.equal(pkg.certification, 'not-assessed')
  assert.ok(pkg.tests >= 2 && packagePage.includes(pkg.profile))
  assert.equal(pkg.cases.length, pkg.tests)
  assert.equal(createHash('sha256').update(readFileSync('out/downloads/' + pkg.archive)).digest('hex'), pkg.sha256)
  assert.ok(packagePage.includes('href="/downloads/' + pkg.archive + '"'))
  const guide = 'https://github.com/whatifthisworks/openhealth/tree/main/packages/' + id
  assert.ok(packagePage.includes('href="' + guide + '"'))
  interfaceLinks.add(guide)
  interfaceFiles.push(pkg.archive)
}
// Syntax highlighting splits shell commands across spans.
const country = pages.get('/modules/country-profiles/').match(/<article\b[^>]*>([\s\S]*?)<\/article>/)[1].replace(/<[^>]*>/g, '')
assert.ok(search.includes('"page_id":"/modules/country-profiles"'))
assert.ok(pages.get('/').includes('href="/modules/country-profiles/"'))
for (const token of ['landesmodule.html', 'openhealth-country-v1', 'openhealth-country-check-v1',
  'openhealth-country-receipt-v1', 'openhealth-country-comparison-v1', 'openhealth-country-release-v1',
  'Module/XZ-1.1.1.ohland', 'Ergebnisse/DE.ohvergleich', 'Ergebnisse/XZ.ohvergleich',
  'DE-0042', 'XZ-0042', 'landesmodule:paket', 'test:country-build', 'test:country-recovery',
  'node sdk.cjs country beispiele/country/xz-1.1.0.json beispiele/country/xz-1.1.1.json']) {
  assert.ok(country.includes(token), 'Missing regional example ' + token)
}
const discharge = pages.get('/modules/discharge/').match(/<article\b[^>]*>([\s\S]*?)<\/article>/)[1].replace(/<[^>]*>/g, '')
assert.ok(search.includes('"page_id":"/modules/discharge"'))
assert.ok(pages.get('/').includes('href="/modules/discharge/"'))
for (const token of ['entlassung.html', 'uebersicht.html', 'Lea.ohsicht', 'Auszug.ohhilfe', 'Lea-Testuebersicht-9',
  'Lea-Abschluss.ohsicht', 'Lea-Berichtigung.ohsicht', 'Lea-Neupruefung.ohsicht',
  'Praxis-am-Markt.ohstelle', 'test:discharge-recovery', 'entlassung:paket',
  'Klinik am Park', 'Praxis am Markt', 'Pflege Nord', 'Pflege Süd', 'Apotheke am Tor', 'Labor West',
  'BEF-H9-2', 'openhealth-discharge-v1', 'openhealth-overview-v1', 'openhealth-emergency-v1']) {
  assert.ok(discharge.includes(token), 'Missing discharge exercise step ' + token)
}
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
const patientOperations = ['answerPortalMove', 'checkPortalRequest', 'exportPortalAppointment', 'submitPortalWish']
assert.deepEqual(operations.filter(op => !op.requiresSession).map(op => op.slug).sort(),
  [...patientOperations, 'deliverAppointmentQuestion'].sort())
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
const home = pages.get('/api/household/')
assert.ok(home.includes('begleitung.html') && home.includes('Terminwunsch.json') && home.includes('Maja-Testmappe-8'))
assert.ok(search.includes('"page_id":"/api/household"'))
const household = operations.filter(op => op.group === 'household')
assert.deepEqual(household.map(op => op.slug).sort(), [...patientOperations, 'listPortalBookings', 'managePortalMove'].sort())
for (const op of household) {
  const route = '/api/reference/household/' + op.slug + '/'
  const html = pages.get(route)
  assert.ok(home.includes(route) && html.includes('href="/api/household/"'), route)
  assert.equal(html.includes('X-OpenHealth-Session'), op.requiresSession)
  assert.ok(op.responses['423'])
  if (op.requiresSession) {
    assert.deepEqual([...op.permissions].sort(), ['core.calendar.manage', 'core.calendar.read', 'core.patients.read'])
  } else {
    assert.ok(html.includes('without a staff session') && html.includes('receipt code only in the JSON body'))
    assert.deepEqual(op.permissions, [])
    const schema = op.body.content['application/json'].schema
    assert.ok(schema.required.includes('code'))
    assert.equal(schema.properties.code.pattern, '^[0-9a-f]{48}$')
    assert.equal(schema.additionalProperties, false)
    if (op.slug !== 'checkPortalRequest') {
      assert.ok(schema.required.includes('confirmed') && schema.properties.confirmed.const === true)
    } else {
      assert.equal(op.responses['200'].content['application/json'].schema.properties.review.const, true)
    }
    if (op.slug === 'exportPortalAppointment') {
      const file = op.responses['200'].content['application/json'].schema
      assert.equal(file.properties.format.const, 'openhealth-appointment-v1')
      assert.equal(file.properties.synthetic.const, true)
      assert.ok(!file.properties.code && !file.properties.contact)
    }
  }
}
const prescriptions = operations.filter(op => op.group === 'hmv')
assert.equal(prescriptions.length, 9)
for (const op of prescriptions) {
  assert.ok(op.requiresSession, op.slug)
  for (const permission of ['core.records.read', 'core.patients.read', 'hmv.prescription.read']) {
    assert.ok(op.permissions.includes(permission), op.slug)
  }
}
const catalog = prescriptions.find(op => op.slug === 'getHmvCatalog')
assert.ok(catalog.parameters.some(p => p.in === 'query' && p.name === 'date' && p.schema.format === 'date'))
assert.ok(catalog.responses['422'])
const writeOrder = prescriptions.find(op => op.slug === 'writeHmvOrder')
assert.ok(writeOrder.permissions.includes('core.records.write') && writeOrder.responses['409'])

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
const filesDE = germanyFiles(release.version)
const checks = [...checklist.matchAll(/^#### ([A-Z]\d+)$/gm)].map(([, id]) => id)
for (const [file, contents] of Object.entries(filesDE)) {
  assert.equal(read('out/downloads/' + file), contents, 'Stale download ' + file)
  assert.ok(pages.get('/germany/').includes('href="/downloads/' + file + '"'))
}
assert.deepEqual([...filesDE['germany-pruefregister.csv'].matchAll(/^"([A-Z]\d+)";/gm)].map(m => m[1]), checks)
assert.equal(filesDE['germany-einreichung.md'].match(/^- \[ \] \[[A-Z]\d+\]/gm)?.length, 81)
assert.equal(checks.length, 81)
assert.equal(filesDE['germany-dmp-faelle.csv'].match(/^"E\d+";/gm)?.length, 94)
assert.equal(filesDE['germany-dmp-faelle.csv'].match(/;"Ausstehend"\r?$/gm)?.length, 94)
assert.equal(filesDE['germany-dmp-nachweis.md'].match(/^### .*\.xsd ·/gm)?.length, 30)
assert.equal(filesDE['germany-pruefregister.csv'].match(/^"E(?:[1-9]|1[0-4])";.*?"◐ Teilweise";.*?germany-dmp-nachweis\.md/gm)?.length, 14)
assert.ok(pages.get('/germany/').includes(checks.length + ' Prüfpunkte'))
assert.equal(paths.filter(path => path.startsWith('/germany/')).length, 19)
assert.equal(pages.get('/germany/kbv/').match(/<td data-label="Nr\.">\d+<\/td>/g)?.length, 15)
assert.equal(read('content/docs/germany/hmv-cases.mdx'), prescriptionCases())
assert.equal(new Set([...checklist.matchAll(/^\| (P[123]-\d+) \|/gm)].map(m => m[1])).size, 39)
assert.equal(checklist.match(/\[Einzeltest\]\(https:.*?\) · \[Befund\]\(https:/g)?.length, 39)
assert.equal(new Set([...checklist.matchAll(/^\| (PF\d{2}\.\d+) \|/gm)].map(m => m[1])).size, 23)
assert.match(checklist, /## Internes Nachweisregister/)
for (const term of ['KVDT', 'eArztbrief', 'eHKS', 'HÄVG', 'Prüffall 06', 'eAU', 'Konformitätsbewertung']) {
  assert.ok(checklist.includes(term) && search.includes(term), term)
}
assert.equal(new Set(checks).size, checks.length)
assert.deepEqual([...checklist.matchAll(/^\| ([A-Z]\d+) \| [^|]+ \| Ausstehend \|/gm)].map(([, id]) => id), checks)
assert.doesNotMatch(checklist, /^---$|<a href=|^- \[x\]|\]\(\//im)
for (const [, id] of checklist.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(checklist.includes('id="' + id + '"'), id)
const germany = pages.get('/germany/')
assert.ok(germany.includes('href="/downloads/' + worksheet + '"') && search.includes('Heilmittel'))
assert.equal(germany.match(/data-review="/g)?.length, checks.length)
for (const id of checks) {
  assert.ok(germany.includes('id="' + id.toLowerCase() + '"'), id)
  assert.ok(search.includes('#' + id.toLowerCase() + '"'), 'Unindexed finding ' + id)
}
for (const slug of JSON.parse(read('content/docs/germany/meta.json')).pages) {
  if (slug === 'index' || slug.startsWith('---')) continue
  const path = '/germany/' + slug + '/'
  assert.ok(pages.has(path) && germany.includes('href="' + path + '"'), path)
  assert.ok(search.includes('"page_id":' + JSON.stringify(path.slice(0, -1))), 'Missing search page ' + path)
}
const officialOrigins = new Set([
  'https://www.haev.de', 'https://www.haevg.de', 'https://docs.haevg-rz.de', 'https://www.gkv-heilmittel.de',
  'https://www.gesetze-im-internet.de', 'https://www.bfarm.de', 'https://www.g-ba.de',
  'https://www.gkv-datenaustausch.de', 'https://www.gkv-spitzenverband.de',
  'https://www.ina.gematik.de', 'https://fachportal.gematik.de',
  'https://www.kbv.de', 'https://update.kbv.de', 'https://zertifizierungsportal2.kbv.de', 'https://eur-lex.europa.eu',
  'https://health.ec.europa.eu', 'https://digital-strategy.ec.europa.eu', 'https://www.iso.org',
  'https://gemspec.gematik.de', 'https://www.bundesfinanzministerium.de',
])
const designSystem = 'https://designsystem.openhealth.whatifthis.works/'
for (const path of ['/', '/contributing/']) {
  assert.ok(pages.get(path).includes('href="' + designSystem + '"'), 'Missing design system link on ' + path)
}
assert.ok(pages.get('/contributing/').includes('id="design-system"'))
let links = 0
for (const [path, html] of pages) {
  for (const [,tag,value] of html.matchAll(/<(a|img|script|link)\b[^>]*?\s(?:href|src)="([^"]*)"/g)) {
    const url = new URL(value, base + path)
    if (url.origin !== base) {
      if (path === '/interfaces/' && tag === 'a' && interfaceLinks.has(url.href)) continue
      if (path === '/requirements/' && tag === 'a' && overviewSources.has(url.href)) continue
      if (tag === 'a' && url.href === designSystem) continue
      if (tag === 'a' && url.origin === 'https://openhealth.whatifthis.works') {
        if (path === '/modules/reservations/' && url.pathname === '/beispiele/studio.json') continue
        if (path === '/start/offline/') {
          if (url.pathname === '/funktionen/' && url.hash === '#praxiswechsel') continue
          if (/^\/beispiele\/(manifest|probe)\.json$/.test(url.pathname)) continue
          if (/^\/openhealth-(praxiswechsel|home|haushalt|entlassung|landesmodule|sdk)-[\d.]+-alpha\.\d+\.zip$/.test(url.pathname)) continue
        }
      }
      if (path.startsWith('/germany/') && tag === 'a') {
        if (officialOrigins.has(url.origin)) continue
        if (url.origin === 'https://github.com' && /^\/whatifthisworks\/openhealth\/(?:blob\/[a-f0-9]{40}\/.+|tree\/[a-f0-9]{40}|actions\/runs\/\d+)$/.test(url.pathname)) continue
        if (['https://tomedo.de/praxissoftware/', 'https://sovdwaer.de/abrechnung', 'https://sovdwaer.de/patienten-rezeptverwaltung'].includes(url.href)) continue
      }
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
  if (entry.isFile() && interfaceFiles.some(file => path === 'out/downloads/' + file)) continue
  assert.ok(entry.isFile() && (Object.keys(filesDE).some(file => path === 'out/downloads/' + file) || /\.(html|txt|css|js|woff2|svg|json|xml|zip)$/.test(path)), path)
  assert.doesNotMatch(path, /(?:^|\/)(?:\.|backups\/|node_modules\/|output\/)/)
  if (path.endsWith('.json')) assert.equal(path, 'out/search.json')
}
assert.deepEqual(readdirSync('out/downloads').sort(), [release.archive, ...Object.keys(filesDE), ...interfaceFiles].sort())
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
  assert.ok(files.includes('modules/country.schema.json'))
  assert.equal(diagnosis.country.length, 6)
  assert.equal(diagnosis.responsibilities.length, 3)
  for (const [prefix, oldCode, newCode] of [['de', 'DE-A', 'DE-B'], ['xz', 'XZ-1', 'XZ-2']]) {
    const file = revision => 'beispiele/country/' + prefix + '-' + revision + '.json'
    const baseline = file('1.0.0')
    const second = file('1.1.0')
    const candidate = file('1.1.1')
    const change = run('country', baseline, second)
    assert.equal(change.format, 'openhealth-country-check-v1')
    assert.equal(change.country, prefix.toUpperCase())
    assert.equal(change.liveApproval, false)
    assert.equal(change.checks.find(c => c.day === '2027-01-14').code, oldCode)
    assert.equal(change.checks.find(c => c.day === '2027-01-15').code, newCode)
    const handover = run('country', second, candidate)
    assert.equal(handover.previous.teamChanged, prefix === 'xz')
    assert.equal(handover.previous.retainedTests, 5)
    assert.equal(handover.previous.retainedRules, 2)
  }
  const originalProfile = 'beispiele/country/xz-1.1.0.json'
  const updated = JSON.parse(read(join(cwd, 'beispiele/country/xz-1.1.1.json')))
  const testProfile = (...args) => {
    writeFileSync(join(cwd, 'candidate.json'), JSON.stringify(updated))
    return spawnSync(process.execPath, ['sdk.cjs', 'country', ...args, 'candidate.json'], { cwd, encoding:'utf8' }).status
  }
  const originalSource = updated.rules[0].source
  updated.rules[0].source = 'Different test source'
  assert.equal(testProfile(), 0)
  assert.equal(testProfile(originalProfile), 1)
  updated.rules[0].source = originalSource
  updated.labels.en.regionalId = 'Synthetic ID'
  assert.equal(testProfile(originalProfile), 0)
  updated.permissions.push('core.records.read')
  assert.equal(testProfile(), 1)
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
  const rule = 'beispiele/abfahrtsregel.json'
  const result = run('rule', rule)
  const sha256 = createHash('sha256').update(readFileSync(join(cwd, rule))).digest('hex')
  assert.deepEqual(result, { ...diagnosis.household, sha256 })
  assert.equal(result.format, 'openhealth-rule-check-v1')
  assert.equal(result.liveApproval, false)
  assert.equal(result.deviceCalls, 0)
  assert.equal(result.pending, 1)
  assert.deepEqual(result.scenarios.filter(row => !row.skipped).map(row => row.departure), ['18.12.2026 · 11:00 Uhr'])
  assert.deepEqual(result.unassigned, ['display', 'light', 'button'])
  writeFileSync(join(cwd, 'invalid-rule.json'), JSON.stringify({ ...JSON.parse(read(join(cwd, rule))), deviceId: 'sample' }))
  const rejected = spawnSync(process.execPath, ['sdk.cjs', 'rule', 'invalid-rule.json'], { cwd, encoding:'utf8' })
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /Vorlage ungültig/)
  console.log('SDK', release.version, 'passed the tutorial, deliberate failure, repair, reservations, Academy, household rule and country profile tests')
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
