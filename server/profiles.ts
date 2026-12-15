import {createHash,createHmac} from 'node:crypto'
import {Router,type Request} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {can} from '../shared/access.js'
import {copyable} from '../shared/form-builder.js'
import {moduleManifest,type ModuleManifest,type ModuleInfo} from '../shared/modules.js'
import {triggerRight,type Trigger,type Workflow} from '../shared/practice.js'
import {profileText,type ProfileItem,type ProfileMapping,type ProfilePreview,type PracticeProfile,type ProfileSource} from '../shared/profiles.js'
import {setupOwner} from '../shared/setup.js'
import type {User} from '../shared/types.js'
import {administrativeActor,syncAccess} from './access.js'
import {indexKey} from './data-protection.js'
import {ApiError,audit,checkReadSession,requirePermission,snapshotTransaction} from './helpers.js'
import {listModules,manifestHash,readCatalog,transition} from './modules/catalog.js'
import {writeOnce} from './operations.js'
import {readPractice,saveVersion} from './practice.js'

import {profile,name,digest} from './profile-format.js'
const mapping=z.strictObject({room:name.optional(),role:name.optional()})
const preview=z.strictObject({profile,mapping})
const commit=preview.extend({confirmed:z.literal(true),token:digest})
const selection=z.strictObject({reviewed:z.array(digest).min(1).max(100).refine(ids=>new Set(ids).size===ids.length)})
const hash=(item:unknown)=>createHash('sha256').update(JSON.stringify(item)).digest('hex')

function owner(user:User) {
  if(!setupOwner(user) || !can(user,'core.workflows.manage')) throw new ApiError(403,'Nur für die Praxisleitung verfügbar.')
}
async function lock(db:PoolClient,req:Request) {
  owner(await administrativeActor(db,req,'core.practice.manage'))
  await db.query('SELECT pg_advisory_xact_lock(1103,1)')
  await db.query('LOCK TABLE module_installations,workflow_rules IN SHARE ROW EXCLUSIVE MODE')
}
function rights(user:User,event:Trigger) {
  if(!can(user,triggerRight[event])) throw new ApiError(403,'Kein Zugriff auf den Regelauslöser.')
}
function manifestOf({active,installed,upgrade,inspection,unsupportedReason,...manifest}:ModuleInfo) {
  return moduleManifest.parse(manifest)
}
async function workflows(db:PoolClient) {
  return (await db.query<Workflow>(`SELECT name,title,event,delay,active,revision,assignee,only_actor AS "onlyActor",notify
    FROM workflow_rules ORDER BY name,id`)).rows
}

// Construct by allow-list. These are configuration reads only. Never fetch
// entries, grants, audit rows, account details or a full backup for export.
async function candidates(db:PoolClient,req:Request) {
  const sources=new Map<string,ProfileSource>()
  function add(item:ProfileItem) {
    const id=hash(item)
    sources.set(id,{id,item})
  }
  const catalog=readCatalog()
  for(const entry of await listModules(db,catalog)) {
    if(!entry.installed || entry.unsupportedReason) continue
    const manifest=manifestOf(entry)
    if(copyable(entry) && !catalog.has(entry.id)) add({kind:'form',manifest})
    else add({kind:'module',id:entry.id,version:entry.version,sha256:manifestHash(manifest)})
  }
  for(const {name,text} of (await readPractice(db)).templates) add({kind:'template',name,text})
  for(const {active,name,title,event,delay} of await workflows(db)) {
    if(!active && can(req.user,triggerRight[event])) add({kind:'rule',name,title,event,delay,active:false})
  }
  return sources
}

type Row=ProfilePreview['rows'][number]
const conflict=(detail:string):Row=>({status:'conflict',detail})
const same:Row={status:'same',detail:'Bereits vorhanden. Bleibt unverändert.'}
const fresh=(detail:string):Row=>({status:'new',detail})

async function plan(db:PoolClient,req:Request,input:PracticeProfile,local:ProfileMapping) {
  const practice=await readPractice(db)
  const rooms=practice.locations.flatMap(l=>l.rooms)
  const {rows:roles}=await db.query<{id:string,name:string}>('SELECT id,name FROM access_roles ORDER BY name,id')
  const role=roles.find(r=>r.id===local.role)?.name
  const room=rooms.find(r=>r===local.room)
  const rules=await workflows(db)
  const catalog=readCatalog()
  const modules=await listModules(db,catalog)
  const pending=new Map<string,ModuleManifest>()
  const ordered:ModuleManifest[]=[]
  const seen=new Set<string>()
  const texts=new Map<number,string>()
  let templateCount=practice.templates.length
  const rows=input.items.map((item,i):Row=>{
    const ref=item.kind==='module'?item.id:item.kind==='form'?item.manifest.id:item.kind+'/'+item.name.toLowerCase()
    if(seen.has(ref)) return conflict('Mehrfach im Profil enthalten. Nur eine Fassung auswählen.')
    seen.add(ref)
    if(item.kind==='module' || item.kind==='form') {
      const current=modules.find(m=>m.id===ref)
      const wanted=item.kind==='form'?manifestHash(item.manifest):item.sha256
      const version=item.kind==='form'?item.manifest.version:item.version
      if(current && (current.version!==version || manifestHash(manifestOf(current))!==wanted)) {
        return conflict('Lokale Version '+current.version+' oder Prüfsumme abweichend. Kein Ersatz.')
      }
      if(current?.installed) return same
      if(item.kind==='form' && current) return conflict('Kennung ist bereits im Katalog belegt.')
      const candidate=item.kind==='form'?item.manifest:catalog.get(ref)
      if(!candidate || current?.unsupportedReason) return conflict('Passende Modulversion im lokalen Katalog fehlt.')
      pending.set(ref,candidate)
      return fresh(candidate.name+' · Inaktiv installieren · '+candidate.permissions.join(', ')+
        (candidate.explicitAccess?' · Formularrechte nur für die Leitung.':' · Lokale Rollen vor Aktivierung prüfen.'))
    }
    const original=profileText(item)
    if((original.includes('{{Raum}}') && !room) || (original.includes('{{Rolle}}') && !role))
      return conflict('Lokale Zuordnung für Raum oder Rolle fehlt.')
    const text=original.replace(/\{\{(Raum|Rolle)\}\}/g,(_,key)=>key==='Raum'?room!:role!)
    texts.set(i,text)
    if(item.kind==='template') {
      const existing=practice.templates.find(t=>t.name.toLowerCase()===item.name.toLowerCase())
      if(existing) return existing.text===text?same:conflict('Vorlage gleichen Namens hat einen anderen Text. Kein Überschreiben.')
      if(text.length>8000 || ++templateCount>25) return conflict('Höchstens 25 Vorlagen mit je 8.000 Zeichen.')
      return fresh(text)
    }
    rights(req.user,item.event)
    const existing=rules.filter(r=>r.name.toLowerCase()===item.name.toLowerCase())
    if(existing.length) return existing.every(r=>!r.active && r.event===item.event && r.delay===item.delay && r.title===text &&
      !r.assignee && !r.onlyActor && !r.notify)?same:conflict('Gleichnamige Regel weicht ab oder ist aktiv. Kein Überschreiben.')
    if(text.length>100) return conflict('Der zugeordnete Titel ist länger als 100 Zeichen.')
    return fresh('Pausiert, ohne Zuweisung und Hinweis · '+text)
  })
  // Dependencies may be supplied in any order. Never install implicit extras.
  const available=new Map(modules.filter(m=>m.installed).map(m=>[m.id,m.version]))
  while(pending.size) {
    const ready=[...pending.values()].find(m=>m.dependencies.every(d=>available.get(d.id)===d.version))
    if(!ready) break
    ordered.push(ready)
    pending.delete(ready.id)
    available.set(ready.id,ready.version)
  }
  for(const [i,item] of input.items.entries()) {
    if(item.kind!=='module' || !pending.has(item.id)) continue
    const missing=pending.get(item.id)!.dependencies.filter(d=>available.get(d.id)!==d.version)
    rows[i]=conflict('Abhängigkeit fehlt · '+missing.map(d=>d.id+' '+d.version).join(', '))
  }
  const sha256=hash(input)
  const token=rows.some(row=>row.status==='conflict')?undefined:
    createHmac('sha256',indexKey('review')).update(JSON.stringify(['profile-v1',req.user.id,req.sessionId,sha256,local,
      practice.revision,rows,role,room])).digest('hex')
  const review:ProfilePreview={profile:input,rows,rooms,roles,sha256,token}
  return {review,catalog,ordered,texts,practice}
}

export function profileRouter(pool:Pool) {
  const router=Router()
  router.use(requirePermission('core.practice.manage','core.modules.install','core.workflows.manage'),(req,_res,next)=>{
    owner(req.user)
    next()
  })
  router.get('/',async(req,res)=>{
    const data=await snapshotTransaction(pool,db=>candidates(db,req))
    await checkReadSession(pool,req)
    res.json([...data.values()])
  })
  router.post('/export',async(req,res)=>{
    const {reviewed}=selection.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      await lock(db,req)
      const available=await candidates(db,req)
      const items=reviewed.map(id=>{
        const current=available.get(id)
        if(!current) throw new ApiError(409,'Bestand geändert. Bitte Auswahl neu prüfen.')
        return current.item
      })
      const data=profile.parse({format:'openhealth-profile',version:1,items})
      await audit(db,req.user.id,'profile.exported',hash(data))
      return data
    })
    res.json(result)
  })
  router.post('/preview',async(req,res)=>{
    const input=preview.parse(req.body)
    const result=await snapshotTransaction(pool,db=>plan(db,req,input.profile,input.mapping))
    await checkReadSession(pool,req)
    res.json(result.review)
  })
  router.post('/commit',async(req,res)=>{
    const input=commit.parse(req.body)
    const result=await writeOnce(req,pool,async db=>{
      await lock(db,req)
      const {review,catalog,ordered,texts,practice}=await plan(db,req,input.profile,input.mapping)
      if(review.token!==input.token) throw new ApiError(409,'Vorschau veraltet oder Konflikt offen. Bitte neu prüfen.')
      for(const module of ordered) {
        const imported=!catalog.has(module.id)
        catalog.set(module.id,module)
        await transition(db,catalog,module.id,'install',req.user.id)
        if(imported) await audit(db,req.user.id,'module.imported',module.id+'.'+manifestHash(module))
      }
      if(ordered.length) await syncAccess(db,false)
      const {revision,...settings}=practice
      const templates=[...practice.templates]
      for(const [i,item] of input.profile.items.entries()) {
        if(review.rows[i].status!=='new') continue
        if(item.kind==='template') templates.push({name:item.name,text:texts.get(i)!})
        if(item.kind==='rule') {
          const {rows:[row]}=await db.query(`INSERT INTO workflow_rules(name,event,title,delay,active,assignee,only_actor,notify)
            VALUES($1,$2,$3,$4,false,NULL,NULL,false) RETURNING id`,[item.name,item.event,texts.get(i),item.delay])
          await saveVersion(db,row.id,req.user.id,'created')
        }
      }
      if(templates.length!==practice.templates.length) {
        await db.query(`INSERT INTO practice_settings(settings,revision) VALUES($1,$2)
          ON CONFLICT(id) DO UPDATE SET settings=excluded.settings,revision=excluded.revision`,[{...settings,templates},revision+1])
        await audit(db,req.user.id,'practice.updated','practice')
      }
      const added=review.rows.filter(r=>r.status==='new').length
      if(added) await audit(db,req.user.id,'profile.imported',review.sha256)
      return {added,unchanged:review.rows.length-added}
    })
    res.json(result)
  })
  return router
}
