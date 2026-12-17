// Only files copied into the builder stage. Check against the release's source.zip before signing.
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const inputs = {}
function collect(path) {
  const info = lstatSync(path)
  if (info.isDirectory()) {
    for (const name of readdirSync(path).sort()) collect(join(path,name))
  } else {
    if (!info.isFile()) throw Error('Ungültige Eingabedatei')
    inputs[path] = createHash('sha256').update(readFileSync(path)).digest('hex')
  }
}
for (const name of ['package.json','package-lock.json','LICENSE','tsconfig.json','tsconfig.server.json',
  'tsconfig.tests.json','vite.config.ts','docs/examples/umzug.json','docs/examples/modulprobe.ts','scripts/build-inputs.mjs',
  'docs/examples/country-approval.json','docs/examples/country','server','shared','web','modules']) collect(name)
process.stdout.write(JSON.stringify(inputs))
