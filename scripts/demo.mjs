import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const file = '.env.demo'
const stop = process.argv[2] === 'stop'
// Keep the demo independent of an existing .env, real database and exported
// application secrets. Only pass through the local Docker CLI's environment.
const env = Object.fromEntries(Object.entries(process.env)
  .filter(([name]) => ['HOME', 'PATH', 'LANG', 'TMPDIR', 'DOCKER_CONFIG', 'XDG_RUNTIME_DIR', 'HMV_PROFILE'].includes(name)))
function run(program, args, extra = {}) {
  execFileSync(program, args, { stdio: 'inherit', env: { ...env, ...extra } })
}
if (!existsSync(file)) {
  if (stop) process.exit(0)
  run('./scripts/setup.sh', ['--demo', '--output', file], { OPENHEALTH_PORT: '5174', KEYCLOAK_PORT: '8182' })
}
const settings = parseEnv(readFileSync(file, 'utf8'))
if (settings.SEED_DEMO !== 'true' || settings.APP_ORIGIN || settings.KEYCLOAK_ORIGIN) {
  throw new Error('Die lokale Demo erfordert eine eigene .env.demo mit lokalen Adressen.')
}
const args = ['compose', '-p', 'openhealth-demo', '--env-file', file]
if (process.argv[2] === 'hmv') env.HMV_PROFILE = 'auto'
if (env.HMV_PROFILE === 'auto' && !stop) {
  if (!existsSync('tmp/hmv/catalog.json')) throw new Error('Zuerst npm run hmv:data für die lokalen Testpersonen und Unterlagen ausführen.')
  mkdirSync('tmp/hmv/updates', {recursive:true})
  env.HMV_UID = String(process.getuid?.() ?? 1000)
  env.HMV_GID = String(process.getgid?.() ?? 1000)
}
if (stop || existsSync('tmp/hmv/catalog.json')) {
  args.push('-f','compose.yaml','-f','compose.hmv.yaml')
  if (stop || env.HMV_PROFILE === 'auto') args.push('--profile','hmv-auto')
  else run('docker', [...args,'--profile','hmv-auto','stop','hmv-updater'])
}
if (stop) {
  run('docker', [...args, 'down'])
  console.log('Demo beendet. Daten und Konten bleiben für den nächsten Start erhalten.')
} else {
  run('docker', [...args, 'up', '--build', '-d', '--wait'])
  console.log('OpenHealth · http://127.0.0.1:' + settings.OPENHEALTH_PORT)
  console.log('Keycloak · admin@openhealth.local · Startkennwort siehe ADMIN_PASSWORD in .env.demo')
  console.log('Nur für synthetische Daten. Mit npm run demo:stop beenden.')
}
