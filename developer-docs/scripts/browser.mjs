import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'

const site = 'http://127.0.0.1'
const output = resolve('out')
const release = JSON.parse(readFileSync('.generated/release.json', 'utf8'))

test('Static docs · search, API access, mobile download and offline text', { timeout: 60000 }, async t => {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL, headless: true })
  t.after(() => browser.close())
  const errors = []
  async function tab(width, javaScriptEnabled = true) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, javaScriptEnabled, locale: 'en-GB' })
    page.setDefaultTimeout(7500)
    page.on('pageerror', issue => errors.push(issue.message))
    await page.route('**/*', route => {
      // Next's [[...slug]] assets include URL-encoded square brackets.
      const url = new URL(route.request().url())
      const file = resolve(output, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''))
      if (url.origin !== site || !file.startsWith(output + sep)) {
        errors.push('Unexpected request outside the local export')
        return route.abort()
      }
      return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
    })
    return page
  }

  const page = await tab(1280)
  await page.goto(site + '/')
  await page.waitForLoadState('networkidle')
  assert.match(await page.locator('.release').innerText(), new RegExp('Schema ' + release.schema))
  assert.ok((await page.locator('.release').innerText()).includes(release.version))
  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog')
  await search.locator('input').fill('deliverAppointmentQuestion')
  await search.getByText('Deliver an encrypted question or retrieve its receipt').first().waitFor()
  await page.keyboard.press('Enter')
  await page.waitForURL(site + '/api/reference/network/deliverAppointmentQuestion/')
  await page.reload()
  const operation = page.locator('article')
  assert.match(await operation.innerText(), /without a staff session/)
  assert.doesNotMatch(await operation.innerText(), /X-OpenHealth-Session/)
  await operation.getByText('View full schema').first().click()
  assert.match(await operation.innerText(), /openhealth-question-v1/)

  const mobile = await tab(360)
  await mobile.goto(site + '/api/network/')
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.locator('article a[href="/api/reference/network/listAppointmentQuestions/"]').click()
  await mobile.waitForURL(site + '/api/reference/network/listAppointmentQuestions/')
  await mobile.locator('article').getByText('X-OpenHealth-Session', { exact: true }).waitFor()
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await mobile.goto(site + '/modules/quickstart/')
  // Fetch through the local route so Chromium's download manager never contacts a server.
  const link = mobile.locator('article a[download]')
  assert.equal(await link.getAttribute('href'), '/downloads/' + release.archive)
  const checksum = await link.evaluate(async anchor => {
    const response = await fetch(anchor.href)
    const hash = await crypto.subtle.digest('SHA-256', await response.arrayBuffer())
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  })
  assert.equal(checksum, release.sha256)

  const plain = await tab(720, false)
  await plain.goto(site + '/api/network/')
  assert.match(await plain.locator('article').innerText(), /Maja-Testmappe-7/)
  await plain.goto(site + '/api/reference/network/manageAppointmentQuestions/')
  assert.match(await plain.locator('article').innerText(), /core\.records\.write/)
  assert.deepEqual(errors, [])
})
