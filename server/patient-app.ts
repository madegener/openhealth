import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {Router} from 'express'
import type {Pool,PoolClient} from 'pg'
import {z} from 'zod'
import {proxyMinutes,type PatientPractice,type ProxyAccess,type ProxyStatus,type ProxyView} from '../shared/patient-app.js'
import {readJson,sealJson} from './data-protection.js'
import {authorizeExerciseRelease} from './exercises.js'
import {enabled,requireFeature} from './features.js'
import {ApiError,audit,identifier,transaction} from './helpers.js'
import {livePilot,pilotLock} from './pilot-state.js'
import {readPractice} from './practice.js'
import {patientQuestion} from './home-network.js'

const code=z.string().trim().regex(/^[A-Za-z0-9_-]{32}$/)
const confirmed=z.literal(true)
const request=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('status'),code}),
  z.strictObject({action:z.literal('share'),code,minutes:z.literal(proxyMinutes),confirmed}),
  z.strictObject({action:z.literal('withdraw'),code,id:identifier,confirmed}),
  z.strictObject({action:z.literal('read'),code:z.string().trim().regex(/^BP-[A-Za-z0-9_-]{32}$/)}),
])
type Grant=ProxyAccess & {
  digest:string
  releaseId:string
  patientId:string
  issuer:string
  withdrawn?:string
}
type Row={id:string,patient_id:string,encrypted:Buffer}
const unavailable=()=>new ApiError(410,'Dieser Zugang ist nicht verfügbar. Bitte bei der Praxis nachfragen.')
const stale=()=>new ApiError(409,'Die Freigabe hat sich geändert. Bitte den Stand erneut prüfen.')
const key=(id:string)=>'extension/'+id
function token(value:string) {
  const digest=createHash('sha256').update(value).digest('hex')
  const id=[digest.slice(0,8),digest.slice(8,12),'4'+digest.slice(13,16),'a'+digest.slice(17,20),digest.slice(20,32)].join('-')
  return {digest,id}
}
function decode(row:Row) {
  const grant=readJson<Grant|{kind:'network'}>(key(row.id),row.encrypted)
  if ('kind' in grant) return
  if (grant.id!==row.id || grant.patientId!==row.patient_id) throw unavailable()
  return grant
}
async function clock(db:PoolClient) {
  const {rows:[{now}]}=await db.query<{now:Date}>('SELECT clock_timestamp() AS now')
  return now
}

// The series row taken by authorizeExerciseRelease serializes grant changes,
// staff withdrawals, plan changes and reads. Use database time after waiting.
async function manage(db:PoolClient,input:Exclude<z.infer<typeof request>,{action:'read'}>):Promise<ProxyStatus> {
  const {r,state}=await authorizeExerciseRelease(db,{code:input.code})
  // Releases predating the app retain only their original permissions.
  if (state!=='current' || !r.shareable) throw unavailable()
  const {rows}=await db.query<Row>(`SELECT id,patient_id,encrypted FROM extension_records
    WHERE feature='proxy' AND patient_id=$1 AND created_at>=clock_timestamp()-interval '24 hours'`,[r.patientId])
  const now=await clock(db)
  const active=rows.map(decode).find(item=>item?.releaseId===r.id && !item.withdrawn && Date.parse(item.expires)>now.getTime())
  if (input.action==='status') return {active:active?{id:active.id,expires:active.expires}:null}
  if (input.action==='withdraw') {
    if (!active || active.id!==input.id) throw stale()
    active.withdrawn=now.toISOString()
    await db.query("UPDATE extension_records SET encrypted=$2,revision=revision+1 WHERE feature='proxy' AND id=$1",
      [active.id,sealJson(key(active.id),active)])
    await audit(db,r.issuer,'proxy.withdrawn',active.id,r.patientId)
    return {active:null}
  }
  if (active) throw stale()
  const {rows:[limit]}=await db.query<{until:Date}>(`SELECT ($1::date+1)::timestamp AT TIME ZONE 'Europe/Berlin' AS until`,[r.expires])
  const deadline=Math.min(limit.until.getTime(),now.getTime()+input.minutes*60000)
  if (deadline<=now.getTime()) throw unavailable()
  const expires=new Date(deadline).toISOString()
  const secret='BP-'+randomBytes(24).toString('base64url')
  const {id,digest}=token(secret)
  const grant:Grant={id,digest,expires,patientId:r.patientId,releaseId:r.id,issuer:r.issuer}
  await db.query("INSERT INTO extension_records(id,feature,patient_id,encrypted) VALUES($1,'proxy',$2,$3)",
    [id,r.patientId,sealJson(key(id),grant)])
  await audit(db,r.issuer,'proxy.created',id,r.patientId)
  return {active:{id,expires},code:secret}
}

async function view(db:PoolClient,secret:string):Promise<ProxyView|null> {
  const {id,digest}=token(secret)
  const load=async()=>{
    const {rows:[row]}=await db.query<Row>("SELECT id,patient_id,encrypted FROM extension_records WHERE feature='proxy' AND id=$1",[id])
    if (!row) throw unavailable()
    const grant=decode(row)
    if (!grant || !timingSafeEqual(Buffer.from(grant.digest),Buffer.from(digest))) throw unavailable()
    return grant
  }
  const grant=await load()
  try {
    if (grant.withdrawn || Date.parse(grant.expires)<=(await clock(db)).getTime()) throw unavailable()
    const {r,sheet,state}=await authorizeExerciseRelease(db,{id:grant.releaseId})
    const current=await load()
    const remainingMs=Date.parse(current.expires)-(await clock(db)).getTime()
    if (current.withdrawn || !(remainingMs>0) || state!=='current' || !r.shareable || current.releaseId!==r.id ||
        current.patientId!==r.patientId || current.issuer!==r.issuer) throw unavailable()
    await audit(db,r.issuer,'proxy.viewed',id,r.patientId)
    // Only the released sheet. Neither feedback nor patient/issuer identifiers.
    return {sheet,expires:current.expires,remainingMs}
  } catch (error) {
    if (!(error instanceof ApiError) || error.status!==410) throw error
    // Commit the denial before responding. Never log unknown codes.
    await audit(db,grant.issuer,'proxy.denied',id,grant.patientId)
    return null
  }
}

export function patientAppRouter(pool:Pool) {
  const router=Router()
  let minute=0,calls=0
  router.use('/patient-app',requireFeature('patientApp'),(req,_res,next)=>{
    if (req.cookies?.openhealth_session || req.get('X-OpenHealth-Session') || req.get('Authorization'))
      throw new ApiError(403,'Bitte einen getrennten Browser ohne Praxisanmeldung verwenden.')
    const now=Math.floor(Date.now()/60000)
    if (minute!==now) {minute=now;calls=0}
    if (++calls>300) throw new ApiError(429,'Bitte in einer Minute erneut versuchen.')
    next()
  })
  const access=<T>(fn:(db:PoolClient)=>Promise<T>)=>transaction(pool,async db=>{
    await pilotLock(db,false)
    if (await livePilot(db)) throw new ApiError(423,'Der Zugang ist während der Pilotphase gesperrt.')
    return fn(db)
  })
  router.get('/patient-app',async(_req,res)=>{
    res.json(await access(async db=>({name:(await readPractice(db)).name,appointments:enabled('portal'),
      exercises:enabled('exercises'),network:true} satisfies PatientPractice)))
  })
  router.post('/patient-app/proxy',requireFeature('exercises'),async(req,res)=>{
    const input=request.parse(req.body)
    const result=input.action==='read'?await access(db=>view(db,input.code)):await access(db=>manage(db,input))
    if (!result) throw unavailable()
    res.json(result)
  })
  router.post('/patient-app/network',async(req,res)=>{
    res.json(await access(db=>patientQuestion(db,req.body)))
  })
  router.use('/patient-app',(_req,res)=>{res.status(404).json({error:'Unbekannte Aktion.'})})
  return router
}
