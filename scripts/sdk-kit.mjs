// SPDX-License-Identifier: AGPL-3.0-only
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { isBuiltin } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const target = process.argv[2] && resolve(process.argv[2])
if (!target || process.argv.length !== 3) throw new Error('node scripts/sdk-kit.mjs <neuer Zielordner>')
process.chdir(dirname(dirname(fileURLToPath(import.meta.url))))
const json = value => JSON.stringify(value, null, 2) + '\n'
const load = name => JSON.parse(readFileSync(name, 'utf8'))
const { version } = load('package.json')
const reserved = readdirSync('modules', { withFileTypes: true }).filter(f => f.isDirectory() && !f.name.startsWith('.'))
  .map(f => f.name).sort()
const result = await build({
  entryPoints: ['scripts/sdk-offline.mjs'], bundle: true, platform: 'node', target: 'node22.12',
  format: 'cjs', preserveSymlinks: true, write: false, metafile: true, charset: 'utf8',
  banner: { js: '// SPDX-License-Identifier: AGPL-3.0-only\nconst sdkCaller = process.cwd(); process.chdir(__dirname);' },
  define: { sdkVersion: JSON.stringify(version), sdkReserved: JSON.stringify(reserved) },
})
const packages = ['zod', 'yaml']
const inputs = Object.keys(result.metafile.inputs).filter(name => !name.startsWith('<define:'))
for (const name of inputs) {
  if (!/^(server|shared|scripts|docs|node_modules)\//.test(name) || name.includes('..')) {
    throw new Error('SDK-Baueingabe außerhalb des Projekts. Zuerst im Quellordner npm ci ausführen.')
  }
  if (name.startsWith('node_modules/') && !packages.includes(name.split('/')[1])) {
    throw new Error('Lizenzangaben fehlen für ' + name)
  }
}
for (const output of Object.values(result.metafile.outputs)) {
  if (output.imports.some(dep => !isBuiltin(dep.path))) throw new Error('Externe Laufzeitabhängigkeit gefunden.')
}

mkdirSync(dirname(target), { recursive: true })
mkdirSync(target, { mode: 0o700 })
const files = {}
function add(name, bytes = readFileSync(name)) {
  mkdirSync(dirname(join(target, name)), { recursive: true })
  writeFileSync(join(target, name), bytes, { flag: 'wx' })
  files[name] = createHash('sha256').update(bytes).digest('hex')
}
add('sdk.cjs', result.outputFiles[0].contents)
add('README.md', readFileSync('docs/sdk-werkstatt.md'))
add('landesmodul-sdk.md', readFileSync('docs/landesmodul-sdk.md'))
add('LICENSE')
add('modules/manifest.schema.json')
add('modules/household.schema.json', readFileSync('docs/examples/household.schema.json'))
add('beispiele/abfahrtsregel.json', readFileSync('docs/examples/abfahrtsregel.json'))
const countryFolder = 'docs/examples/country/'
const countryFiles = ['de', 'xz'].flatMap(id => ['1.0.0', '1.1.0', '1.1.1'].map(v => id + '-' + v + '.json'))
add('modules/country.schema.json', readFileSync(countryFolder + 'country.schema.json'))
for (const name of countryFiles) add('beispiele/country/' + name, readFileSync(countryFolder + name))
const schemas = ['modulprobe', 'academy', 'reservations'].map(id => id + '.schema.json')
for (const name of schemas) add('modules/' + name, readFileSync('docs/examples/' + name))
const reference = 'docs/examples/sprachwerkstatt/'
add('beispiele/sprachwerkstatt/manifest.json', json({ ...load(reference + 'manifest.json'), explicitAccess: true }))
add('beispiele/sprachwerkstatt/probe.json', readFileSync(reference + 'probe.json'))
const group = ['manifest', 'probe', 'lesson'].map(id => 'gruppenangebot/' + id + '.json')
for (const name of group) add('beispiele/' + name, readFileSync('docs/examples/' + name))
for (const name of [...packages, 'esbuild']) {
  const pkg = load('node_modules/' + name + '/package.json')
  add('licenses/' + name + '-' + pkg.version + '.txt', readFileSync('node_modules/' + name +
    (name === 'esbuild' ? '/LICENSE.md' : '/LICENSE')))
}
for (const name of [...inputs.filter(name => !name.startsWith('node_modules/')), 'scripts/sdk-kit.mjs',
  'docs/landesmodul-sdk.md', ...['country.schema.json', ...countryFiles].map(name => countryFolder + name),
  'docs/examples/household.schema.json', 'docs/examples/abfahrtsregel.json', 'shared/household-office.ts',
  'package.json', 'package-lock.json', 'tsconfig.json', 'docs/sdk-werkstatt.md', reference + 'manifest.json', reference + 'probe.json',
  'modules/manifest.schema.json', ...[...schemas, ...group].map(name => 'docs/examples/' + name), 'LICENSE']) {
  add('source/' + name, readFileSync(name))
}
for (const id of reserved) {
  // Only the directory names are build inputs. Never ship local authors' module data.
  add('source/modules/' + id + '/RESERVED', 'Reservierte Modulkennung im Kernkatalog.\n')
}
add('checksums.json', json(files))
console.log('OpenHealth SDK ' + version + ' · ' + target)
