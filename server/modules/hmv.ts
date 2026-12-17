import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {calendarDate} from '../../shared/dates.js'
import {can} from '../../shared/access.js'
import type {ModuleEntry} from '../../shared/modules.js'
import {manualSchema,type ManualCard,orderSchema,approvalSchema,type Catalog,type Order,type Approval,type RecordState,type Legacy,type Issue,type Receipt} from '../../shared/hmv/model.js'
import {approvalStatus,validOn} from '../../shared/hmv/coverage.js'
import {evaluate} from '../../shared/hmv/rules.js'
import {csv} from '../../shared/hmv/statistics.js'
import {allowedPatients} from '../coverage.js'
import {audit,ApiError,identifier,checkReadSession,requirePermission,snapshotTransaction} from '../helpers.js'
import {decodePatient} from '../patients.js'
import {writeOnce} from '../operations.js'
import {insertModuleEntry,activeModule} from './entries.js'
import {readEntries} from './series.js'
import {readCatalog,matchesCatalog} from './catalog.js'
import {catalogOn,releaseOn,updateStatus} from './hmv-updates.js'
import {testPrint} from './hmv-print.js'

const folder=process.env.HMV_DATA_DIR||'tmp/hmv'
const testHash='c31fd8f0395041e3d32107978883e0755f8ecb838c396a48f099557ba997873c'
const regularHash='c1658dfa64813629ffcd9a56aa666325c8d051cef74127a85496efab099db81f'
const profile=process.env.HMV_PROFILE||'prf'
// Keep existing GKV records available to the automatic profile. A fixed
// comparison must never change its drafts, totals, approvals or cancellations.
export function historyPartition(id:string) {
  if(id==='prf') return 'prf'
  if(id==='auto') return 'gkv'
  if(id==='2027-01-01') return 'comparison-2027-01-01'
  throw new ApiError(409,'Unbekanntes Heilmittelprofil.')
}
const partition=historyPartition(profile)
const automatic=profile==='auto'
const updates=join(folder,'updates')
const version=automatic?'auto':profile==='prf'?testHash:regularHash
const hash=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex')
type Data=Catalog & {cards:Record<string,string>[],hashes:Record<string,string>}
export function readVerified(dir:string,file:string,expected:string) {
  const path=join(dir,file)
  if(!existsSync(path)) throw new ApiError(409,'Lokale Daten fehlen. npm run hmv:data und bei Bedarf den Stichtagsimport ausführen.')
  const raw=readFileSync(path)
  if(hash(raw)!==expected) throw new ApiError(409,'Unbekannter oder beschädigter Stand. Prüfbestand neu einlesen.')
  return raw
}
export function loadProfile(dir:string,id:string):Data {
  if(id!=='prf'&&id!=='2027-01-01') throw new ApiError(409,'Kein freigegebener Katalog für dieses Profil.')
  const test=JSON.parse(readVerified(dir,'catalog.json',testHash).toString()) as Data
  if(id==='prf') return test
  const regular=JSON.parse(readVerified(dir,'vergleich-2027-01-01.json',regularHash).toString()) as Data
  return {...regular,cards:test.cards,hashes:{...test.hashes,...regular.hashes}}
}
let cached:Data|undefined
export function testData():Data {
  return cached??=loadProfile(folder,automatic?'prf':profile)
}
const base={revision:z.string().length(64)}
const dated={...base,catalogVersion:z.string().regex(/^[a-f0-9]{64}$/).optional(),catalogDate:z.iso.date().optional()}
export const hmvCommand=z.discriminatedUnion('action',[
  z.strictObject({...base,action:z.literal('legacy'),legacy:z.strictObject({
    date:z.iso.date().refine(d=>d<'2020-10-01'),source:z.string().trim().min(1).max(120),content:z.string().trim().min(1).max(7000)
  })}),
  z.strictObject({...dated,action:z.literal('manual'),card:manualSchema}),
  z.strictObject({...dated,action:z.literal('proof'),date:z.iso.date()}),
  z.strictObject({...dated,action:z.literal('issue'),order:orderSchema,confirmed:z.literal(true),acceptWarnings:z.boolean()}),
  z.strictObject({...dated,action:z.literal('prepare'),order:orderSchema.nullable()}),
  z.strictObject({...base,action:z.literal('cancel'),target:identifier}),
  z.strictObject({...dated,action:z.literal('approval'),approval:approvalSchema,target:identifier.optional()}),
])
type Event={action:'manual',card:ManualCard}|{action:'legacy',legacy:Legacy}|{action:'proof',date:string}|{action:'issue',receipt:Receipt}|{action:'prepare',order:Order|null}|{action:'cancel',target:string,date:string}|
  {action:'approval',approval:Approval,target?:string}
export function ledger(entries:ModuleEntry[],source=partition) {
  const history:Issue[]=[],approvals:RecordState['approvals']=[]
  const legacy:Legacy[]=[]
  let draft:Order|undefined,manual:ManualCard|undefined
  const proofs:string[]=[]
  for(const entry of [...entries].reverse()) {
    const event=JSON.parse(String(entry.values.data)) as Event & {partition?:string}
    // Receipts written before the January profile only used the KBV test catalogue.
    if((event.partition??'prf')!==source) continue
    const id=entry.id
    switch(event.action) {
      case 'legacy':legacy.unshift(event.legacy);break
      case 'manual':
        if(!manual||manual.Kostentraegerkennung!==event.card.Kostentraegerkennung||
          manual.Versicherten_ID!==event.card.Versicherten_ID||manual.SKT4124!==event.card.SKT4124) proofs.length=0
        manual=event.card
        break
      case 'proof':proofs.unshift(event.date);break
      case 'issue':
        history.unshift({...event.receipt,id,author:entry.authorName,authorId:entry.authorId})
        draft=undefined
        break
      case 'prepare':draft=event.order??undefined;break
      case 'approval':
        if(event.target) {
          const index=approvals.findIndex(a=>a.id===event.target)
          if(index>=0) approvals.splice(index,1)
        }
        approvals.unshift({...event.approval,id})
        break
      case 'cancel': {
        const item=history.find(i=>i.id===event.target)
        if(item) item.canceled=event.date
      }
    }
  }
  return {history,approvals,draft,legacy,proof:proofs[0],proofs,manual}
}
async function load(db:PoolClient,id:string,lock=false):Promise<RecordState> {
  const {rows:[row]}=await db.query('SELECT id,revision,protected_data FROM patients WHERE id=$1'+(lock?' FOR UPDATE':''),[id])
  if(!row) throw new ApiError(404,'Akte nicht gefunden.')
  const {firstName:first,lastName:last,birthDate:birth,revision}=decodePatient(row)
  const egk=testData().cards.find(c=>c.birth===birth&&c.Vorname===first&&c.Nachname===last)
  const entries=await readEntries(db,'hmv',[id],true)
  const {proof,manual,...events}=ledger(entries)
  const card:Record<string,string>=egk??manual??{}
  return {...events,manual:egk?undefined:manual,person:{id,first,last,birth,card,proof:card.Versicherten_ID||card.SKT4124?proof:undefined,region:'39',lanr:'838382202',bsnr:'391234511'},
    automatic,version,revision:hash(JSON.stringify([id,revision,version,entries[0]?.id]))}
}
function prepare(cmd:z.infer<typeof hmvCommand>,state:RecordState):Event {
  if(cmd.revision!==state.revision) throw new ApiError(409,'Die Akte wurde zwischenzeitlich geändert. Bitte neu laden und prüfen.')
  function matching(date?:string):Catalog {
    if(!automatic) return testData()
    if(!('catalogVersion' in cmd)||!cmd.catalogVersion||!date||cmd.catalogDate&&cmd.catalogDate!==date)
      throw new ApiError(409,'Stammdaten für dieses Datum laden und prüfen.')
    return catalogOn(updates,date,cmd.catalogVersion)
  }
  switch(cmd.action) {
    case 'legacy':
      if(cmd.legacy.date<state.person.birth) throw new ApiError(400,'Altbeleg vor der Geburt.')
      return {action:'legacy',legacy:cmd.legacy}
    case 'manual':
      if(state.person.card.Versicherten_ID&&!state.manual) throw new ApiError(400,'Die Test-eGK ist für die Bedruckung verbindlich.')
      if(!Object.hasOwn(matching(cmd.catalogDate).carriers?.iks??{},cmd.card.Kostentraegerkennung)) throw new ApiError(400,'Kennung nicht im Kostenträgerstamm.')
      return {action:'manual',card:cmd.card}
    case 'proof':
      if(!(state.person.card.Versicherten_ID||state.person.card.SKT4124)||!validOn(matching(cmd.date),cmd.date)) throw new ApiError(400,'Keine passenden Test-VSD für diesen Tag.')
      return {action:'proof',date:cmd.date}
    case 'cancel':
      if(!state.history.some(i=>i.id===cmd.target&&!i.canceled)) throw new ApiError(409,'Kein stornierbarer Beleg in dieser Akte.')
      return {action:'cancel',target:cmd.target,date:calendarDate()}
    case 'approval': {
      const data=matching(cmd.catalogDate)
      const a=cmd.approval
      const group=data.groups.find(g=>g.id===a.group)
      const allowed=(list:{name:string}[])=>list.filter(m=>a.remedies.includes(m.name)).length
      const existing=state.approvals.find(x=>x.id===cmd.target)
      const samePlan=a.carrier===state.person.card.Kostentraegerkennung || existing?.carrier===a.carrier ||
        !approvalStatus({...a,until:''},state.person,automatic?cmd.catalogDate!:data.validFrom||calendarDate(),data)
      if(!group||!samePlan||allowed(group.primary)>([1,4].includes(group.area)?1:3)||allowed(group.extra)>1||allowed(group.combo)&&a.remedies.length>1||
        new Set(a.codes).size!==a.codes.length||new Set(a.remedies).size!==a.remedies.length||
        a.codes.some(c=>!Object.hasOwn(data.icd,c))||
        a.remedies.some(n=>![...group.primary,...group.extra,...group.combo].some(m=>m.name===n))||
        cmd.target&&!existing)
        throw new ApiError(400,'Kasse, Diagnose, Gruppe und Genehmigungsbezug prüfen.')
      return {action:'approval',approval:a,target:cmd.target}
    }
    case 'prepare':
      if(cmd.order) matching(cmd.order.date)
      return {action:'prepare',order:cmd.order}
    case 'issue': {
      const data=matching(cmd.order.date)
      if(Object.keys(cmd.order.prices).some(k=>!Object.hasOwn(data.prices,k))) throw new ApiError(400,'Unbekannte Preisposition.')
      if(cmd.order.date<state.person.birth) throw new ApiError(400,'Ausstellungsdatum vor der Geburt.')
      const result=evaluate(cmd.order,data,state)
      if(result.blocked || result.receipt.warnings.length&&!cmd.acceptWarnings)
        throw new ApiError(422,result.messages.filter(m=>m.level!=='info').map(m=>m.rule+' · '+m.text).join(' '))
      return {action:'issue',receipt:result.receipt}
    }
  }
}
export function hmvRouter(pool:Pool) {
  const router=Router()
  const catalog=readCatalog()
  const path='/hmv/patients/:patientId/orders'
  const access=async(db:PoolClient,write=false)=>{
    const manifest=await activeModule(db,'hmv',write?'entries:write':'entries:read')
    if(!matchesCatalog(manifest,catalog.get('hmv'))) throw new ApiError(409,'Modulstand prüfen.')
  }
  router.use('/hmv',requirePermission('core.records.read','core.patients.read','hmv.prescription.read'),(_req,res,next)=>{
    if(process.env.SEED_DEMO!=='true'||res.locals.pilot) throw new ApiError(403,'Muster 13 ist nur im Demobetrieb mit Testdaten verfügbar.')
    next()
  })
  router.get('/hmv/updates',async(req,res)=>{
    await snapshotTransaction(pool,db=>access(db))
    await checkReadSession(pool,req)
    res.json(automatic?updateStatus(updates):{automatic:false,releases:[]})
  })
  router.get('/hmv/catalog',async(req,res)=>{
    await snapshotTransaction(pool,db=>access(db))
    const date=z.iso.date().optional().parse(req.query.date)??calendarDate()
    const {cards,hashes,...data}:Catalog & Partial<Pick<Data,'cards'|'hashes'>>=automatic?catalogOn(updates,date):testData()
    await checkReadSession(pool,req)
    res.json(data)
  })
  router.get('/hmv/comparison',async(req,res)=>{
    await snapshotTransaction(pool,db=>access(db))
    const raw=readVerified(folder,'vergleich-2027-01-01.json',regularHash)
    await checkReadSession(pool,req)
    res.type('application/json').send(raw)
  })
  router.get('/hmv/references/:name',async(req,res)=>{
    const name=z.enum(['heilmittel-2025.pdf','heilmittel-2027.pdf','diagnosen.pdf','rahmen.pdf']).parse(req.params.name)
    await snapshotTransaction(pool,db=>access(db))
    const raw=readVerified(folder,name,testData().hashes[name])
    await checkReadSession(pool,req)
    res.type('application/pdf').send(raw)
  })
  router.get(path,async(req,res)=>{
    const pid=identifier.parse(req.params.patientId)
    const state=await snapshotTransaction(pool,async db=>{
      await access(db)
      const state=await load(db,pid)
      await audit(db,req.user.id,'hmv.viewed','hmv',pid)
      return state
    })
    await checkReadSession(pool,req)
    res.json(state)
  })
  router.post(path,requirePermission('core.records.write'),async(req,res)=>{
    const pid=identifier.parse(req.params.patientId)
    const cmd=hmvCommand.parse(req.body)
    const right=cmd.action==='issue'||cmd.action==='legacy'?'prescription':cmd.action==='proof'||cmd.action==='manual'?'prepare':cmd.action
    if(!can(req.user,'hmv.'+right+'.write')) throw new ApiError(403,'Keine Berechtigung für diesen Vorgang.')
    const result=await writeOnce(req,pool,async db=>{
      await access(db,true)
      const event=prepare(cmd,await load(db,pid,true))
      const summary={manual:'Testpersonalien',legacy:'Altbeleg',proof:'Testnachweis',issue:'Testverordnung',cancel:'Storno',approval:'Genehmigung',prepare:'Entwurf'}[event.action]
      const data=JSON.stringify({...event,partition})
      if(data.length>10000) throw new ApiError(400,'Eintrag zu lang. Bitte Freitexte kürzen.')
      // A test issue must fit the same paper layout used for the later download.
      if(event.action==='issue') await testPrint({...event.receipt,id:'00000000',author:req.user.name,authorId:req.user.id})
      if(automatic&&event.action==='issue') releaseOn(updates,event.receipt.order.date,event.receipt.version)
      const saved=await insertModuleEntry(db,req.user,'hmv',pid,'prescription',{summary,data})
      await audit(db,req.user.id,'hmv.'+cmd.action,'hmv.'+saved.id,pid)
      return {id:saved.id}
    },db=>access(db,true))
    await checkReadSession(pool,req)
    res.status(201).json(result)
  })
  router.get(path+'/:orderId/pdf',async(req,res)=>{
    const pid=identifier.parse(req.params.patientId)
    const item=await snapshotTransaction(pool,async db=>{
      await access(db)
      const state=await load(db,pid)
      const item=state.history.find(i=>i.id===req.params.orderId&&!i.canceled)
      if(!item) throw new ApiError(404,'Keine aktive Verordnung in dieser Akte.')
      await audit(db,req.user.id,'hmv.print','hmv.'+item.id,pid)
      return item
    })
    const pdf=await testPrint(item,req.query.mode==='overlay')
    await checkReadSession(pool,req)
    res.type('application/pdf').send(pdf)
  })
  router.route('/hmv/statistics').get(requirePermission('hmv.statistics.read'),stats)
    .post(requirePermission('hmv.statistics.read','hmv.export.read','core.export.run'),stats)
  async function stats(req:import('express').Request,res:import('express').Response) {
    const selection=req.method==='POST'?z.strictObject({ids:z.array(identifier).min(1).optional(),includeCanceled:z.boolean().optional()}).parse(req.body):null
    if(selection&&!selection.ids&&!selection.includeCanceled) throw new ApiError(400,'Auswahl fehlt.')
    const ids=selection?.ids&&new Set(selection.ids)
    const items=await snapshotTransaction(pool,async db=>{
      await access(db)
      const {rows}=await db.query<{id:string}>('SELECT DISTINCT patient_id AS id FROM module_entries WHERE module_id=$1 AND ($2::uuid[] IS NULL OR patient_id=ANY($2))',['hmv',allowedPatients(req)])
      const records=await readEntries(db,'hmv',rows.map(r=>r.id),true)
      const own=ledger(records).history.filter(i=>(!i.canceled||selection?.includeCanceled)&&i.authorId===req.user.id&&(!ids||ids.has(i.id)))
      if(ids&&selection?.ids?.length!==own.length) throw new ApiError(409,'Auswahl oder Berechtigung geändert.')
      await audit(db,req.user.id,selection?'hmv.export':'hmv.statistics','hmv')
      return own
    })
    await checkReadSession(pool,req)
    if(selection) res.type('text/csv').send(csv(items))
    else res.json(items)
  }
  return router
}
