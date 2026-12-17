// The release gate must never interpret a skipped database test as success.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

if (!process.env.TEST_DATABASE_URL?.trim()) {
  console.error('Freigabe abgebrochen. TEST_DATABASE_URL für eine eigene Testdatenbank fehlt.')
  process.exit(1)
}

const files = ['server','shared','web'].flatMap(dir =>
  readdirSync(dir, {recursive:true}).filter(file => file.endsWith('.test.ts')).map(file => dir + '/' + file))
// Auto-discovery alone would also be green if a suite was accidentally deleted.
const required = [
  'server/kim','server/video','server/session-protocol','server/upgrade18',
  'web/country-profile','web/country-lab','web/dmp','web/germany-lab','web/germany-review','server/country-profiles',
  'web/discharge','web/discharge-evidence','web/discharge-personal',
  'server/household-office','web/household','web/household-bridge','web/household-rides',
  'server/home-network','web/home','web/home-diary',
  'server/portfolio-issuer','web/portfolio',
  'server/modules/reservations','server/academy','server/studio','server/partner-exchange',
  'server/maintenance','server/marketplace','server/devices','server/patient-app','server/planning',
  'server/portal','server/exercises','server/visits','server/sites','server/standortprobe',
  'server/practice-overview','server/profiles','server/profile-handover','server/tablet','server/modules/speech',
  'server/today','server/modules/goals','server/ai-report','server/form-builder','web/setup','server/waiting','server/document-inbox','web/document-inbox',
  'server/workshop','server/sdk-kit','server/benchmark-report',
  'server/authoring','server/document-scope','server/exchange-lab','server/partner-lab','server/model-trial','server/roadmap',
  'server/modules/hmv','server/modules/hmv-catalog','server/modules/hmv-updates','server/modules/remedies','server/modules/specialty','server/modules/community','server/search',
  'server/modules/fees','server/modules/billing-contract','server/modules/billing-pdf','server/modules/billing',
  'server/psychotherapy','server/modules/quota-board','server/modules/quota-drafts',
  'server/modules/quota','server/modules/quota-contract','server/quota-access',
  'server/upgrade10', 'server/workflow', 'server/acceptance', 'server/sdk', 'server/pilot-control', 'web/pilot-register', 'server/import', 'server/exit', 'server/desk', 'server/rehearsal',
  'server/keycloak-ops','server/rotation', 'server/recovery', 'server/calendar', 'server/modules/series', 'server/modules/manifest', 'server/modules/upgrade',
  'server/audit', 'server/documents', 'server/team', 'server/records',
  'server/access', 'server/archive', 'server/auth', 'server/core', 'server/coverage',
  'server/data-protection', 'server/exchange', 'server/modules/routes', 'server/pilot',
  'server/practice', 'web/retry', 'web/session',
]
const missing = required.filter(name => !files.includes(name + '.test.ts'))
if (missing.length) throw new Error('Pflichtprüfungen fehlen für ' + missing.join(', '))
// Bound simultaneous test files. Each database suite already creates its own
// connections and some also start child processes. Keep per-test limits intact.
const result = spawnSync(process.execPath, ['--import','tsx','--test','--test-concurrency=3','--test-reporter=tap',...files.sort()], {
  encoding:'utf8', stdio:['ignore','pipe','inherit'], maxBuffer:16*1024*1024,
})
if (result.error) throw result.error
process.stdout.write(result.stdout)
const summary = Object.fromEntries([...result.stdout.matchAll(/^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$/gm)]
  .map(([,name,n])=>[name,Number(n)]))
if (result.status !== 0 || !summary.tests || summary.pass !== summary.tests ||
    ['fail','cancelled','skipped','todo'].some(key => summary[key] !== 0)) {
  console.error('Freigabe abgebrochen. Fehler, ausgelassene Tests oder unvollständiger Prüfbericht.')
  process.exit(1)
}
