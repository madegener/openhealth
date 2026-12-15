import { z } from 'zod'
import { moduleManifest } from '../../shared/modules.js'
import { assertSupported, readManifest } from './catalog.js'

const argument = process.argv[2]
if (argument === '--schema') {
  console.log(JSON.stringify(z.toJSONSchema(moduleManifest), null, 2))
} else if (argument) {
  try {
    const manifest = readManifest(argument)
    assertSupported(manifest)
    console.log(`Gültiges Modul „${manifest.name}“ (${manifest.id}, ${manifest.version})`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Manifest ungültig.')
    process.exitCode = 1
  }
} else {
  console.error('Bitte das Modulverzeichnis oder --schema angeben.')
  process.exitCode = 1
}
