import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import { basename, join } from 'node:path'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import {parseDocument} from 'yaml'
import { moduleManifest, newerVersion, type ModuleInfo, type ModuleInspection, type ModuleManifest } from '../../shared/modules.js'
import { ApiError, audit } from '../helpers.js'
import {checkMarketModule} from '../marketplace-store.js'

type Catalog = Map<string, ModuleManifest>
const actions = { install: 'module.installed', activate: 'module.activated', deactivate: 'module.deactivated' }

// Neither HTTP parameters nor manifest
// values are used to construct paths, SQL identifiers or executable imports.
export function readYaml(text:string) {
  if(Buffer.byteLength(text)>128*1024) throw new ApiError(413,'Manifest zu groß.')
  try {
    const doc=parseDocument(text,{schema:'core',version:'1.2',strict:true,uniqueKeys:true,stringKeys:true})
    if(doc.errors.length || doc.warnings.length) throw new Error()
    return doc.toJS({maxAliasCount:0}) as unknown
  } catch {
    throw new ApiError(400,'Bitte ein einzelnes YAML-Dokument ohne Aliase oder eigene Tags wählen.')
  }
}

export function readManifest(directory: string) {
  const paths=['manifest.json','manifest.yaml','manifest.yml'].map(name=>join(directory,name)).filter(existsSync)
  if (paths.length!==1) throw new Error('Genau ein Manifest pro Modulverzeichnis erforderlich.')
  const [path]=paths
  const file = lstatSync(path)
  if (!file.isFile() || file.size > 128 * 1024) throw new Error('Ungültige Manifestdatei')
  const source=readFileSync(path,'utf8')
  const manifest = moduleManifest.parse(path.endsWith('.json') ? JSON.parse(source) : readYaml(source))
  if (Buffer.byteLength(JSON.stringify(manifest))>128*1024) throw new Error('Manifest zu groß.')
  if (manifest.id !== basename(directory)) throw new Error('Verzeichnisname stimmt nicht mit id überein')
  return manifest
}

export function readCatalog(dir = 'modules'): Catalog {
  const catalog: Catalog = new Map()
  for (const folder of readdirSync(dir, { withFileTypes: true })) {
    if (!folder.isDirectory() || folder.name.startsWith('.')) continue
    const directory = join(dir, folder.name)
    try {
      const manifest = readManifest(directory)
      catalog.set(manifest.id, manifest)
    } catch {
      console.warn('Ungültiges Modul übersprungen:', directory)
    }
  }
  return catalog
}

// A pinned pre-upgrade version may already hold sensitive entries.
const bundled=readCatalog()
export const isBundled=(id:string)=>bundled.has(id)
export const bundledRestrictedModules=[...bundled.values()].filter(m=>m.quotaSeries || m.explicitAccess).map(m=>m.id)

function unsupportedReason(manifest: ModuleManifest) {
  if (manifest.apiVersion !== 1) return 'Diese API-Version wird nicht unterstützt.'
  if (manifest.kind !== 'declarative') return 'Diese Laufzeit ist noch nicht verfügbar.'
}

export function assertSupported(manifest: ModuleManifest) {
  const reason = unsupportedReason(manifest)
  if (reason) throw new ApiError(409, reason)
}

// Never trust an imported author's claims of origin or approval. Hash the
// normalized schema output, which has stable key ordering even after JSONB.
export function manifestHash(manifest:ModuleManifest) {
  return createHash('sha256').update(JSON.stringify(manifest)).digest('hex')
}

export function inspectModule(manifest:ModuleManifest, origin:ModuleInspection['origin'],
    modules:ModuleInfo[], preview=false):ModuleInspection {
  const activating=!preview && modules.some(m=>m.id===manifest.id && m.installed)
  const missing=manifest.dependencies.find(d=>!modules.some(m=>m.id===d.id && m.version===d.version &&
    m.installed && (!activating || m.active)))
  const blocked=unsupportedReason(manifest) ||
    (preview && modules.some(m=>m.id===manifest.id) ? 'Diese Modulkennung existiert bereits.' : undefined) ||
    (missing && `Abhängigkeit fehlt oder ist inaktiv · ${missing.id} ${missing.version}`)
  return {origin,sha256:manifestHash(manifest),publication:manifest.publication,blocked}
}

// Older installations of the same version predate publication metadata.
// Compare every operational field, including grants, forms and dependencies.
export function matchesCatalog(manifest:ModuleManifest,source:ModuleManifest|undefined) {
  return !!source && isDeepStrictEqual(source,source.publication && !manifest.publication
    ? {...manifest,publication:source.publication} : manifest)
}

export async function inspectCatalog(db:Pool, catalog:Catalog) {
  const modules=await listModules(db,catalog)
  const {rows}=await db.query("SELECT action,entity_id FROM audit_log WHERE action IN ('module.imported','module.community') AND patient_id IS NULL")
  const receipts=new Set(rows.filter(r=>r.action==='module.imported').map(r=>r.entity_id))
  const community=new Set(rows.filter(r=>r.action==='module.community').map(r=>r.entity_id.split('.')[0]))
  for (const info of modules) {
    const {installed,active,upgrade,unsupportedReason,inspection,...manifest}=info
    const source=catalog.get(info.id)
    const imported=receipts.has(info.id+'.'+manifestHash(manifest))
    const matches=matchesCatalog(manifest,source)
    const origin=imported ? 'offline' : matches || upgrade ? 'bundled' : 'pinned'
    const check=inspectModule(manifest,origin,modules)
    if (imported && community.has(info.id)) check.communityVerifiedAtImport=true
    if (!manifest.publication && origin==='bundled' && source?.publication) {
      const {changes}=source.publication
      const index=changes.findIndex(c=>c.version===manifest.version)
      if (index>=0) check.publication={...source.publication,changes:changes.slice(index)}
    }
    info.inspection=check
  }
  return modules
}

export async function listModules(db: Pool | PoolClient, catalog: Catalog): Promise<ModuleInfo[]> {
  const modules = new Map<string, ModuleInfo>()
  for (const manifest of catalog.values()) {
    modules.set(manifest.id, { ...manifest, installed: false, active: false, unsupportedReason: unsupportedReason(manifest) })
  }
  // Keep the installed version pinned until the owner reviews an update.
  const result = await db.query('SELECT manifest, active FROM module_installations ORDER BY id')
  for (const row of result.rows) {
    const manifest = moduleManifest.parse(row.manifest)
    const candidate=catalog.get(manifest.id)
    const upgrade=candidate && acceptsUpdate(manifest,candidate) ? candidate : undefined
    modules.set(manifest.id, { ...manifest, installed: true, active: row.active,
      ...(upgrade && {upgrade}), unsupportedReason: unsupportedReason(manifest) })
  }
  return Array.from(modules.values())
}

// Only offer additive upgrades from a known, exact predecessor shipped with
// the app. A similar-looking side-loaded manifest must never be substituted.
function acceptsUpdate(previous:ModuleManifest,next:ModuleManifest) {
  // The number sequence counts all issued and cancelled entries of installed
  // ledgers. Never remove this preset or promote generic entries to documents.
  if (previous.explicitAccess!==next.explicitAccess || previous.invoicing || (next.invoicing &&
      (previous.forms.length!==1 || previous.forms[0].id!=='service'))) return false
  if ((!next.series && !next.quotaSeries && !next.invoicing && !next.goalSeries) ||
      previous.series || unsupportedReason(next)) return false
  // An installed quota ledger must keep its preset and unit unchanged.
  if (previous.quotaSeries && !isDeepStrictEqual(previous.quotaSeries,next.quotaSeries)) return false
  if(previous.id!==next.id || previous.author!==next.author ||
    !isDeepStrictEqual(previous.permissions,next.permissions) ||
    !isDeepStrictEqual(previous.dependencies,next.dependencies)) return false
  if(!newerVersion(next.version,previous.version)) return false
  try {
    const path=join('modules',previous.id,previous.version+'.json')
    if(!lstatSync(path).isFile() || !matchesCatalog(previous,moduleManifest.parse(JSON.parse(readFileSync(path,'utf8'))))) return false
  } catch {return false}
  return previous.forms.every(form=>{
    const current=next.forms.find(f=>f.id===form.id)
    if(!current || !isDeepStrictEqual(current.output,form.output)) return false
    // Display labels may change. Field identifiers, types, options and
    // constraints are preserved. New fields on an old form must be optional.
    return form.fields.every(field=>{
      const currentField=current.fields.find(f=>f.id===field.id)
      return currentField && isDeepStrictEqual({...currentField,label:field.label},field)
    }) && current.fields.every(f=>!f.required || form.fields.some(old=>old.id===f.id))
  })
}

export async function upgradeModule(db:PoolClient,catalog:Catalog,id:string,actor:string,body:unknown) {
  const {from,version}=z.strictObject({from:z.string(),version:z.string(),confirmed:z.literal(true)}).parse(body)
  await db.query('LOCK TABLE module_installations IN SHARE ROW EXCLUSIVE MODE')
  const installed=await listModules(db,catalog)
  const item=installed.find(m=>m.id===id)
  if (!item?.installed || item.version!==from || item.upgrade?.version!==version) {
    throw new ApiError(409,'Keine passende Aktualisierung verfügbar. Bitte den Katalog neu laden.')
  }
  if(installed.some(m=>m.installed && m.dependencies.some(dep=>dep.id===id))) {
    throw new ApiError(409,'Ein installiertes Modul benötigt die bisherige Version.')
  }
  await db.query('UPDATE module_installations SET manifest=$2,series_since=clock_timestamp() WHERE id=$1',[id,item.upgrade])
  await audit(db,actor,'module.upgraded',id+'.'+version)
}

export async function transition(db: PoolClient, catalog: Catalog, id: string, action: keyof typeof actions, actorId: string) {
  // Serialize lifecycle changes so that a concurrent deactivation cannot
  // invalidate another module's dependency check.
  await db.query('LOCK TABLE module_installations IN SHARE ROW EXCLUSIVE MODE')
  const modules = await listModules(db, catalog)
  const info = modules.find(item => item.id === id)
  if (!info) throw new ApiError(404, 'Modul nicht gefunden.')
  if (action !== 'install' && !info.installed) throw new ApiError(409, 'Bitte zuerst das Modul installieren.')
  if (action === 'install' && info.installed) return info
  // Bundled demo modules also run during upgrades from schemas that predate
  // the registry. The marketplace cannot publish under a bundled identifier.
  if(action!=='deactivate' && !isBundled(id)) {
    await checkMarketModule(db,id,action,action==='install'?catalog.get(id):undefined)
  }
  if (action !== 'install' && info.active === (action === 'activate')) return info

  if (action === 'deactivate') {
    const dependent = modules.find(item => item.active && item.dependencies.some(dep => dep.id === id))
    if (dependent) throw new ApiError(409, `Bitte zuerst das Modul „${dependent.name}“ deaktivieren.`)
  } else {
    assertSupported(info)
    for (const dependency of info.dependencies) {
      const match = modules.find(item => item.id === dependency.id && item.version === dependency.version)
      if (!match?.installed || (action === 'activate' && !match.active)) {
        throw new ApiError(409, `Benötigtes Modul fehlt oder ist inaktiv: ${dependency.id} ${dependency.version}.`)
      }
    }
  }

  if (action === 'install') {
    await db.query('INSERT INTO module_installations(id, manifest) VALUES ($1, $2)', [id, catalog.get(id)])
    info.installed = true
  } else {
    info.active = action === 'activate'
    await db.query('UPDATE module_installations SET active = $1 WHERE id = $2', [info.active, id])
  }
  await audit(db, actorId, actions[action], id)
  return info
}

export async function migrateModules(db: PoolClient, seedDemo: boolean) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS module_installations (
      id text PRIMARY KEY,
      manifest jsonb NOT NULL CHECK (manifest->>'id' = id),
      active boolean NOT NULL DEFAULT false
    );
    CREATE TABLE IF NOT EXISTS module_entries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      module_id text NOT NULL REFERENCES module_installations(id),
      patient_id uuid NOT NULL REFERENCES patients(id),
      form_id text NOT NULL,
      fields jsonb NOT NULL,
      author_id uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS module_by_patient ON module_entries(module_id, patient_id, created_at DESC);
  `)
  if (seedDemo) {
    const catalog = readCatalog()
    const ids = z.array(z.string()).parse(JSON.parse(readFileSync('modules/demo.json', 'utf8')))
    const { rows: [admin] } = await db.query("SELECT id FROM users WHERE role = 'admin' AND active LIMIT 1")
    for (const id of ids) {
      await transition(db, catalog, id, 'install', admin.id)
      await transition(db, catalog, id, 'activate', admin.id)
    }
  }
}
