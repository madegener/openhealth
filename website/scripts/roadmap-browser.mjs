import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import next from 'next'
import { resolve } from 'node:path'

const output = resolve('public')
const roadmap = JSON.parse(readFileSync('content/roadmap.json', 'utf8'))
const { version, schema, groups } = roadmap
const previous = groups.find(group => group.id === '4.0').steps
const portfolio = groups.find(group => group.id === '6.0').steps
const home = groups.find(group => group.id === '7.0').steps
const household = groups.find(group => group.id === '8.0').steps
const discharge = groups.find(group => group.id === '9.0').steps
const steps = groups.find(group => group.id === '10.0').steps

test('Website · Next.js, Funktionen, Laborstufen, Versionssuche und Direktlinks', { timeout: 60000 }, async t => {
  const dir = mkdtempSync(resolve(tmpdir(), 'openhealth-site-'))
  process.env.OPENHEALTH_SURVEY_DIR = dir
  const app = next({ dev: false })
  await app.prepare()
  const server = createServer(app.getRequestHandler())
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const site = 'http://127.0.0.1:' + server.address().port
  t.after(async () => {
    server.close()
    await app.close()
    rmSync(dir, { recursive: true })
  })
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL, headless: true })
  t.after(() => browser.close())
  const errors = []
  async function tab(width, javaScriptEnabled = true) {
    const page = await browser.newPage({ viewport: { width, height: 880 }, javaScriptEnabled, locale: 'de-DE' })
    page.setDefaultTimeout(7500)
    page.on('pageerror', issue => errors.push(issue.message))
    // Allow only the local Next.js server. This test never contacts a project or practice server.
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== site) {
        errors.push('Unerwarteter externer Zugriff')
        return route.abort()
      }
      return route.continue()
    })
    return page
  }
  assert.equal(steps.length, 6)
  const page = await tab(1280)
  await page.goto(site + '/')
  assert.equal(await page.locator('.hero a[href="/projekt/#stand"]').count(), 0)
  const hero = page.locator('.hero')
  assert.equal(await hero.getByText('Online-Demo öffnen', { exact: true }).count(), 0)
  assert.equal(await hero.getByText('Rundgang starten', { exact: true }).count(), 0)
  await hero.getByRole('button', { name: 'Online-Demo', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'Fachbereich wählen' })
  await picker.waitFor()
  const configured = process.env.OPENHEALTH_DEMO_URL?.trim()
  const demo = new URL(configured?.startsWith('https://') ? configured : 'https://demo.openhealth.whatifthis.works/')
  for (const name of ['Physiotherapie', 'Psychotherapie', 'Hausarztpraxis']) {
    const url = new URL(await picker.getByRole('link', { name: new RegExp('^' + name) }).getAttribute('href'))
    demo.searchParams.set('fachbereich', name.toLowerCase())
    assert.equal(url.href, demo.href)
  }
  await page.keyboard.press('Escape')
  await picker.waitFor({ state: 'hidden' })
  assert.match(await page.locator('.paths-roadmap h3').innerText(), /10\.0 Alpha/)
  assert.match(await page.locator('.paths-roadmap').innerText(), /Insel Auen/)
  await page.goto(site + '/projekt/#stand')
  const stand = await page.locator('#stand').innerText()
  assert.ok(stand.includes(version) && stand.includes('Schema ' + schema))
  await page.goto(site + '/entwickler/#gruppenangebot')
  await page.locator('#gruppenangebot').waitFor()
  await page.locator('img[src="/medikamentendrohne.webp"]').evaluate(image => image.decode())
  const docsBase = process.env.OPENHEALTH_DOCS_URL?.trim()
  const docs = docsBase?.startsWith('https://') ? docsBase.replace(/\/+$/, '') + '/' : 'https://docs.openhealth.whatifthis.works/'
  const docLinks = page.locator('main a[hreflang="en"]')
  const targetsInDocs = await docLinks.evaluateAll(links => links.map(link => link.href))
  assert.deepEqual(targetsInDocs.slice(0, 2), [docs, docs + 'api/reference/'])
  assert.ok(targetsInDocs.every(url => url.startsWith(docs)))
  for (const [section, path] of [
    ['installation', 'start/demo/'], ['module', 'modules/quickstart/'], ['gruppenangebot', 'modules/reservations/'],
    ['erweiterung', 'modules/quickstart/#create-the-module'], ['api', 'api/sessions/#count-patients-and-appointments'],
  ]) {
    assert.equal(await page.locator('#' + section + ' a[href="' + docs + path + '"]').count(), 1)
  }
  const kit = await page.locator('#module a[download][href$=".zip"]').getAttribute('href')
  assert.equal(kit, '/openhealth-sdk-' + version + '.zip')
  assert.ok(existsSync(output + kit))
  await page.locator('#module summary').click()
  assert.ok((await page.locator('#module').innerText()).includes(createHash('sha256').update(readFileSync(output + kit)).digest('hex')))
  assert.ok(execFileSync('unzip', ['-Z1', output + kit], { encoding: 'utf8' }).split('\n').includes('beispiele/abfahrtsregel.json'))
  for (const file of ['manifest.json', 'probe.json']) {
    const example = execFileSync('unzip', ['-p', output + kit, 'beispiele/sprachwerkstatt/' + file])
    assert.deepEqual(example, readFileSync(output + '/beispiele/' + file), 'SDK-Beispiel weicht ab ' + file)
  }
  assert.equal(await page.locator('main article').count(), 3)
  assert.match(await page.locator('#erweiterung pre').innerText(), /node sdk\.cjs new equipment/)
  assert.match(await page.locator('#api pre').innerText(), /GET \/api\/v1\/patients[\s\S]+GET \/api\/v1\/appointments/)
  assert.match(await page.locator('#gruppenangebot pre').innerText(), /node sdk\.cjs probe beispiele\/gruppenangebot/)
  const guide = docs + 'start/offline/'
  const instructions = readFileSync('../developer-docs/content/docs/start/offline.mdx', 'utf8')
  assert.ok(targetsInDocs.includes(guide))
  for (const [id, fragment] of Object.entries({
    'praxiswechsel': 'document-handover',
    'home': 'appointment-question',
    'terminfragen': 'patient-app',
    'haushalt': 'rescheduled-pickup',
    'regel': 'departure-rule',
    'entlassung': 'hospital-discharge',
    'uebersicht': 'patient-view',
    'landesmodule': 'country-profiles',
    'landesmodul-sdk': 'profile-changes',
  })) {
    await page.goto(site + '/entwickler/#' + id)
    const link = page.locator('#' + id)
    await link.waitFor()
    assert.equal(await link.getAttribute('href'), guide + '#' + fragment)
  }
  assert.equal(JSON.parse(readFileSync(output + '/beispiele/studio.json', 'utf8')).source.capacity, 6)
  for (const [id, file, detail] of [
    ['praxiswechsel', '/openhealth-praxiswechsel-6.0.0-alpha.1.zip', 'portfolio_reader.py preview lieferung.json'],
    ['home', '/openhealth-home-7.0.0-alpha.1.zip', 'Maja-Testmappe-7'],
    ['haushalt', '/openhealth-haushalt-8.0.0-alpha.1.zip', 'Maja-Testmappe-8'],
    ['entlassung', '/openhealth-entlassung-9.0.0-alpha.1.zip', 'entlassung.html'],
    ['landesmodule', '/openhealth-landesmodule-' + version + '.zip', 'landesmodule.html'],
  ]) {
    assert.ok(instructions.includes(detail) && instructions.includes(file), id)
    assert.equal((await fetch(site + file, { method: 'HEAD' })).ok, existsSync('public' + file))
    if (existsSync(output + file)) {
      const hash = createHash('sha256').update(readFileSync(output + file)).digest('hex')
      assert.ok(instructions.includes(hash), 'Prüfsumme für ' + id)
      if (id === 'entlassung') {
        const files = execFileSync('unzip', ['-Z1', output + file], { encoding: 'utf8' }).trim().split('\n')
        assert.equal(files.filter(path => path.includes('/Stellen/') && path.endsWith('.ohstelle')).length, 6)
        for (const asset of ['entlassung.html', 'uebersicht.html', 'Lea.ohsicht', 'Lea-Abschluss.ohsicht',
          'Lea-Berichtigung.ohsicht', 'Lea-Neupruefung.ohsicht', 'docs/entlassung.md',
          'Stellen/Praxis-am-Markt.ohstelle', 'Quellen/scripts/discharge-recovery.mjs',
          'docs/plan-und-befund.md', 'docs/notfalluebersicht.md']) {
          assert.ok(files.includes('OpenHealth-Entlassung-9.0.0-alpha.1/' + asset), 'Übungsdatei fehlt ' + asset)
        }
      } else if (id === 'landesmodule') {
        const files = execFileSync('unzip', ['-Z1', output + file], { encoding: 'utf8' }).trim().split('\n')
        const root = 'OpenHealth-Landesmodule-' + version + '/'
        assert.ok(files.includes(root + 'landesmodule.html'))
        const json = (archive, path) => JSON.parse(execFileSync('unzip', ['-p', output + archive, path], { encoding: 'utf8' }))
        for (const country of ['DE', 'XZ']) {
          const receipt = json(file, root + 'Belege/' + country + '.json')
          const comparison = json(file, root + 'Ergebnisse/' + country + '.ohvergleich')
          assert.equal(receipt.format, 'openhealth-country-receipt-v1')
          assert.equal(receipt.regionalId, country + '-0042')
          assert.equal(receipt.sessions.length, 6)
          assert.equal(receipt.totalMinutes, 180)
          assert.equal(comparison.format, 'openhealth-country-comparison-v1')
          for (const revision of ['1.0.0', '1.1.0', '1.1.1']) {
            const release = json(file, root + 'Module/' + country + '-' + revision + '.ohland')
            const example = json(kit, 'beispiele/country/' + country.toLowerCase() + '-' + revision + '.json')
            assert.equal(release.format, 'openhealth-country-release-v1')
            assert.deepEqual(release.profile, example, 'SDK und Übung weichen ab ' + country + '-' + revision)
          }
        }
      } else if (id === 'home' || id === 'haushalt') {
        const files = execFileSync('unzip', ['-Z1', output + file], { encoding: 'utf8' }).trim().split('\n')
        const exerciseFiles = id === 'home'
          ? ['testpraxis.html', 'Termincodes.txt', 'Papierprobe.pdf', 'Einladung-West.json', 'Einladung-Nord.json']
          : ['anzeige.html', 'begleitung.html', '01-Vorschlag.json', '02-Umbuchung.json', '03-Absage.json',
              'Abfahrtsregel.json', 'Kanal-B.json', 'Zuerst lesen.txt', 'haushalt.md', 'begleitung.md',
              'haussteuerung.md', 'terminabgleich.md', 'sdk-werkstatt.md']
        for (const asset of ['unterlagen.html', 'Maja.ohmappe', ...exerciseFiles]) {
          assert.ok(files.some(path => path.split('/').at(-1) === asset), 'Übungsdatei fehlt ' + asset)
        }
      }
    }
  }
  assert.match(instructions, /node sdk\.cjs rule beispiele\/abfahrtsregel\.json/)
  const kitFiles = execFileSync('unzip', ['-Z1', output + kit], { encoding: 'utf8' }).split('\n')
  assert.ok(kitFiles.includes('modules/country.schema.json'))
  for (const country of ['de', 'xz']) {
    for (const revision of ['1.0.0', '1.1.0', '1.1.1']) assert.ok(kitFiles.includes('beispiele/country/' + country + '-' + revision + '.json'))
  }
  assert.ok(instructions.includes('node sdk.cjs country beispiele/country/xz-1.1.0.json beispiele/country/xz-1.1.1.json'))
  assert.ok(instructions.includes('/api/reference/#network'))
  assert.match(instructions, /Lea-Testuebersicht-9/)
  assert.match(instructions, /Lea-Berichtigung\.ohsicht/)
  await page.goto(site + '/funktionen/')
  const targets = await page.locator('.feature-links a[href^="/roadmap/"]').evaluateAll(links => links.map(link => link.hash))
  const lab = groups.flatMap(group => group.steps.filter(step => step.lab))
  for (const step of lab) {
    assert.ok(targets.includes('#v' + step.version.replace('.', '-')), 'Funktionsseite fehlt Verweis auf ' + step.version)
  }
  for (const item of await page.locator('.feature-item').all()) {
    if (!await item.locator('details').evaluate(panel => panel.open)) await item.locator('summary').click()
    await item.locator('.screen,.feature-example').first().waitFor()
    await item.locator('.screen img').evaluateAll(images => Promise.all(images.map(image => image.decode())))
  }
  for (const width of [861, 980, 981, 1060, 1061, 1100, 1160, 1161, 1201, 1330, 1331, 1480, 1481]) {
    await page.setViewportSize({ width, height: 768 })
    const rows = await page.locator('.feature-nav a').evaluateAll(links => new Set(links.map(link => link.offsetTop)).size)
    assert.equal(rows, 1, 'Die fixierte Funktionsnavigation soll bei ' + width + ' px in eine Zeile passen.')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  for (const [id, prefix, names, width] of [
    ['praxiswechsel', 'portfolio', ['timeline', 'preview', 'receipts'], 1201],
    ['home', 'home', ['week', 'preview', 'answer'], 861],
    ['haushalt', 'haushalt', ['termin', 'regel', 'anzeige'], 1341],
    ['entlassung', 'entlassung', ['klinik', 'labor', 'uebersicht', 'notfall'], 981],
    ['landesmodule', 'landesmodule', ['serie', 'vergleich', 'wechsel'], 1061],
  ]) {
    for (const name of names) {
      const path = '/screens/' + prefix + '-' + name + '.png'
      assert.equal(await page.locator('#' + id + ' .screen img[src="' + path + '"]').count(), Number(existsSync('public' + path)))
    }
    await page.setViewportSize({ width, height: 768 })
    await page.locator('.feature-nav a[href="#' + id + '"]').click()
    await page.locator('#' + id + ' summary').first().click()
    const heading = await page.locator('#' + id + ' h2').boundingBox()
    const navigation = await page.locator('.feature-nav').boundingBox()
    assert.ok(heading?.y >= navigation.y + navigation.height, 'Die Navigation verdeckt die Überschrift von ' + id)
  }
  await page.setViewportSize({ width: 1280, height: 880 })
  await page.goto(site + '/roadmap/')
  await page.locator('#v10-0[open] #v9-1[open]').waitFor()
  for (const target of targets) assert.equal(await page.locator(target).count(), 1, target)
  assert.equal(await page.locator('.rm-version').count(), 121)
  assert.equal(await page.getByText('In 10.0 Alpha erproben', { exact: true }).count(), 61)
  assert.match(await page.locator('.rm-history').textContent(), /61 Schritte bis 9\.6 im Labor/)
  assert.match(await page.locator('.intro').innerText(), /10\.0 Alpha kannst du 61 Schritte/)
  const priorities = groups.filter(group => ['11.0', '12.0', '13.0', '14.0', '15.0'].includes(group.id))
  assert.deepEqual(await page.locator('.rm-priorities a').evaluateAll(links => links.map(link => link.hash)),
    ['#v11-0', '#v12-0', '#v13-0', '#v14-0', '#v15-0'])
  assert.equal(priorities.flatMap(group => group.steps).filter(step => step.lab === null).length, 30)
  assert.deepEqual(await page.locator('.rm-priorities a:has(small)').evaluateAll(links => links.map(link => link.hash)),
    ['#v13-0', '#v14-0', '#v15-0'])
  await page.locator('.rm-priorities a[href="#v13-0"]').click()
  await page.locator('#v13-0[open] #v12-1').waitFor()
  assert.match(await page.locator('#v13-0 h2').innerText(), /KIM und eArztbrief/)
  await page.locator('.intro a[href="#v11-0"]').click()
  await page.locator('#v11-0[open] #v10-1').waitFor()
  assert.match(await page.locator('#v11-0 .rm-label').innerText(), /Vorschlag ab 10\.1/)
  await page.locator('#v10-0 > summary').click()
  await page.locator('.intro a[href="#v10-0"]').click()
  await page.locator('#v10-0[open] #v9-1').waitFor()
  const search = page.getByRole('searchbox', { name: 'Roadmap durchsuchen' })
  for (const step of steps) {
    await search.fill(step.version)
    await page.locator('#v10-0[open] #v' + step.version.replace('.', '-') + '[open]').waitFor()
    await page.getByText('1 passende Etappe', { exact: true }).waitFor()
    assert.deepEqual(await page.locator('.rm-version').allTextContents(), [step.version])
    assert.ok((await page.locator('#v10-0').innerText()).includes(step.lab))
  }
  for (const term of ['10.0 Alpha', version, 'Schema ' + schema]) {
    await search.fill(term)
    await page.locator('#v10-0 #v9-1').waitFor()
    assert.deepEqual(await page.locator('.rm-version').allTextContents(), steps.map(step => step.version))
  }
  await search.fill('10.1')
  await page.locator('#v10-1[open]').waitFor()
  assert.doesNotMatch(await page.locator('#v10-1').innerText(), /Alpha erproben/)
  await search.fill('20.0')
  await page.locator('#v20-0[open]').waitFor()
  assert.equal(await page.locator('.rm-card').count(), 1)
  await search.press('Escape')
  await page.locator('#stand').waitFor()
  for (const [query, step] of [['PTV 2', '10-2'], ['KVDT', '11-4'], ['Videosprechstunde', '13-1'], ['Testdiktat', '14-2']]) {
    await search.fill(query)
    await page.locator('#v' + step).waitFor()
  }
  await search.press('Escape')
  await page.locator('.intro a[href="/vergleich/"]').click()
  await page.locator('table tbody tr').first().waitFor()
  const proposals = await page.locator('table a[href^="/roadmap/"]').evaluateAll(links => links.map(link => link.hash))
  const planned = new Set(priorities.flatMap(group => group.steps.map(step => '#v' + step.version.replace('.', '-'))))
  assert.equal(proposals.length, 10)
  for (const hash of proposals) assert.ok(planned.has(hash), 'Fehlendes Ziel aus dem Vergleich ' + hash)
  const mobile = await tab(360)
  await mobile.goto(site + '/vergleich/')
  await mobile.locator('a[href="/roadmap/#v13-1"]').click()
  await mobile.locator('#v14-0[open] #v13-1[open]').waitFor()
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/entwickler/#home')
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.equal(await mobile.locator('#home').getAttribute('href'), guide + '#appointment-question')
  await mobile.goto(site + '/entwickler/#api')
  assert.ok(await mobile.locator('#api pre').isVisible())
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/funktionen/')
  await mobile.locator('.feature-nav [aria-current]').waitFor()
  await mobile.locator('a[href="#patientenkontakt"]').click()
  await mobile.locator('#patientenkontakt .screen').first().click()
  await mobile.locator('dialog[open] img').evaluate(image => image.decode())
  await mobile.getByRole('button', { name: 'Schließen', exact: true }).click()
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.locator('a[href="/roadmap/#v3-5"]').click()
  await mobile.locator('#v4-0[open] #v3-5[open]').waitFor()
  assert.ok((await mobile.locator('#v3-5').innerText()).includes(previous[4].lab))
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/funktionen/#praxiswechsel')
  await mobile.locator('#praxiswechsel a[href="/roadmap/#v5-2"]').click()
  await mobile.locator('#v6-0[open] #v5-2[open]').waitFor()
  assert.ok((await mobile.locator('#v5-2').innerText()).includes(portfolio[1].lab))
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/funktionen/#home')
  await mobile.locator('#home summary').last().click()
  await mobile.locator('#home a[href="/roadmap/#v6-5"]').click()
  await mobile.locator('#v7-0[open] #v6-5[open]').waitFor()
  assert.ok((await mobile.locator('#v6-5').innerText()).includes(home[4].lab))
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/funktionen/#haushalt')
  await mobile.locator('#haushalt a[href="/roadmap/#v7-4"]').click()
  await mobile.locator('#v8-0[open] #v7-4[open]').waitFor()
  assert.ok((await mobile.locator('#v7-4').innerText()).includes(household[3].lab))
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/funktionen/#entlassung')
  await mobile.locator('#entlassung summary').last().click()
  await mobile.locator('#entlassung a[href="/roadmap/#v8-5"]').click()
  await mobile.locator('#v9-0[open] #v8-5[open]').waitFor()
  assert.ok((await mobile.locator('#v8-5').innerText()).includes(discharge[4].lab))
  assert.equal(await mobile.locator('#v8-5 a[hreflang="en"]').getAttribute('href'), guide + '#patient-view')
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/funktionen/#landesmodule')
  await mobile.locator('#landesmodule summary').nth(1).click()
  await mobile.locator('#landesmodule a[href="/roadmap/#v9-4"]').click()
  await mobile.locator('#v10-0[open] #v9-4[open]').waitFor()
  assert.ok((await mobile.locator('#v9-4').innerText()).includes(steps[3].lab))
  assert.equal(await mobile.locator('#v9-4 a[hreflang="en"]').getAttribute('href'), guide + '#profile-changes')
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const offline = await tab(720, false)
  await offline.goto(site + '/roadmap/')
  assert.equal(await offline.locator('.rm-priorities a').count(), 5)
  await offline.locator('#v9-6 > summary').click()
  assert.ok((await offline.locator('#v9-6').innerText()).includes(steps.at(-1).lab))
  assert.equal(await offline.getByRole('searchbox').count(), 0)
  await offline.goto(site + '/funktionen/#praxiswechsel')
  assert.equal(await offline.locator('#praxiswechsel details').count(), 3)
  await offline.locator('#praxiswechsel details').nth(1).locator('summary').click()
  assert.match(await offline.locator('#praxiswechsel details[open]').innerText(), /23\. November/)
  await offline.goto(site + '/funktionen/#home')
  assert.equal(await offline.locator('#home details').count(), 3)
  await offline.locator('#home summary').last().click()
  assert.match(await offline.locator('#home details[open]').innerText(), /Termincode/)
  await offline.goto(site + '/funktionen/#haushalt')
  assert.equal(await offline.locator('#haushalt details').count(), 3)
  await offline.locator('#haushalt summary').last().click()
  assert.match(await offline.locator('#haushalt details[open]').innerText(), /Testlampe/)
  await offline.goto(site + '/funktionen/#entlassung')
  assert.equal(await offline.locator('#entlassung details').count(), 4)
  await offline.locator('#entlassung summary').last().click()
  assert.match(await offline.locator('#entlassung details[open]').innerText(), /Notfallübersicht/)
  await offline.goto(site + '/funktionen/#landesmodule')
  assert.equal(await offline.locator('#landesmodule details').count(), 3)
  await offline.locator('#landesmodule summary').last().click()
  assert.match(await offline.locator('#landesmodule details[open]').innerText(), /Team C/)
  await offline.goto(site + '/entwickler/#landesmodule')
  await offline.locator('#landesmodule').waitFor()
  assert.equal(await offline.locator('#landesmodule').getAttribute('href'), guide + '#country-profiles')
  assert.deepEqual(errors, [])
})
