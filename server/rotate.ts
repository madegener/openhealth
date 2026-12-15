// Offline maintenance entry point. The target key is accepted only on stdin,
// never in command-line arguments, logs or a second container environment.
import { Pool } from 'pg'
import { rotate, RotationError } from './rotation.js'

async function readKey() {
  let value=''
  if (process.stdin.isTTY) throw new RotationError('Neue Schlüsseldatei über Standardeingabe bereitstellen.')
  for await (const chunk of process.stdin) {
    value+=chunk.toString('latin1')
    if (value.length>66) break
  }
  if (!/^[\da-f]{64}(?:\r?\n)?$/i.test(value)) throw new RotationError('Schlüsseldatei muss genau 64 Hexzeichen enthalten.')
  return value.slice(0,64)
}

const pool=new Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:10000,max:1})
try {
  const args=process.argv.slice(2)
  if (args.length>1 || (args.length && !/^--(?:abort|status|pause-after=[1-9]\d*)$/.test(args[0]))) {
    throw new RotationError('Aufruf mit --abort, --status, --pause-after=N oder ohne Argumente.')
  }
  if (!process.env.DATABASE_URL && !process.env.PGDATABASE) throw new RotationError('Datenbankkonfiguration fehlt.')
  const result=await rotate(pool,args[0]==='--abort'?{abort:true}:{
    next:await readKey(),status:args[0]==='--status',
    pauseAfter:args[0]?.startsWith('--pause-after=')?Number(args[0].split('=')[1]):undefined,
  })
  console.log(JSON.stringify(result))
} catch (error) {
  console.error(error instanceof RotationError ? error.message :
    'Schlüsselwechsel fehlgeschlagen. Datenbank, beide Schlüssel und Integrität prüfen. Wartungszustand vor dem Start klären.')
  process.exitCode=1
} finally {
  await pool.end()
}
