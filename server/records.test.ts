import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {berlinTime,fromBerlin} from '../shared/records.js'
import {requestCopy, samplePdf, testServer} from './testing.js'

const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
const person={firstName:'Klara',lastName:'Müller',birthDate:'1996-02-13',phone:'030 1012345'}
async function fixture(t:TestContext) {
  const {login,url,pool}=await testServer(t)
  const session=await login()
  async function response(path:string,body?:unknown,method=body?'POST':'GET',headers=session,key?:string) {
    return fetch(url+path,{method,headers:{...headers,...(key?{'Idempotency-Key':key}:{}),
      ...(Buffer.isBuffer(body) ? {'Content-Type':'application/octet-stream','X-OpenHealth-Filename':'Privat.pdf'} :
        {'Content-Type':'application/json'})},
      body:Buffer.isBuffer(body)?new Uint8Array(body):JSON.stringify(body)})
  }
  async function call(path:string,body?:unknown,status=200,method?:string,headers=session,key?:string) {
    const res=await response(path,body,method,headers,key)
    if(res.status!==status) assert.fail(path+' '+res.status+' '+await res.text())
    if(status===204) return
    if(res.headers.get('content-type')?.includes('zip')) return Buffer.from(await res.arrayBuffer())
    return res.json()
  }
  const create=(input:object)=>call('/patients',input,201)
  return {login,url,pool,session,call,create,response}
}

test('Aufnahme stoppt gleichzeitige Dubletten. Bestätigung bindet Sitzung, Namen und Trefferstand',pg,async t=>{
  const {create,call,response,login,pool}=await fixture(t)
  const pair=await Promise.all([response('/patients',person),response('/patients',person)])
  assert.deepEqual(pair.map(r=>r.status).sort(),[201,409])
  const first=await pair.find(r=>r.status===201)!.json()
  const {current}=await pair.find(r=>r.status===409)!.json()
  assert.equal(current.kind,'duplicates')
  assert.equal(current.matches[0].id,first.id)
  assert.equal(current.matches[0].phone,undefined)
  const input={...person,duplicateToken:current.token}
  await call('/patients',input,409,'POST',await login())
  await call('/patients',{...input,firstName:'Clara'},409)
  await call('/patients',{...input,lastName:'Mueller'},409)
  await call('/patients',{...input,birthDate:'1996-02-14'},409)
  await call('/patients/'+first.id,{phone:'neu',revision:1},200,'PATCH')
  const check=await call('/patients',input,409)
  assert.notEqual(check.current.token,current.token)
  const second=await create({...input,duplicateToken:check.current.token})
  assert.notEqual(second.id,first.id)
  const other=await create({...person,lastName:'Weber'})
  await call('/patients/'+other.id,{revision:1,lastName:'Müller'},409,'PATCH')
  assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='patient.duplicate.confirmed'")).rowCount,1)
  assert.equal((await call('/patients')).length,3)
})

test('Praxisleitung ordnet Akten reversibel zu. Rollen, Herkunft und beide Originale bleiben getrennt',pg,async t=>{
  const {call,create,pool,login}=await fixture(t)
  const a=await create(person)
  const b=await create({...person,lastName:'Winter'})
  const c=await create({...person,lastName:'Sommer'})
  const path='/patients/'+a.id, other='/patients/'+b.id
  await call(other+'/entries',{title:'Zweite Akte',content:'Getrennte Notiz'},201)
  const data={relatedId:b.id,confirmed:true,reason:'Früherer Nachname',revision:1,relatedRevision:1}
  const keycloakId=randomUUID()
  await call('/users',{name:'Empfang',email:'desk@example.invalid',keycloakId,role:'reception'},201)
  const staff=await login(keycloakId)
  await call(path+'/links',undefined,403,'GET',staff)
  await call(path+'/links',data,403,'POST',staff)
  await call(path+'/links',{...data,revision:2},409)
  await call(path+'/links',{...data,confirmed:false},400)
  const key=randomUUID()
  const {id}=await call(path+'/links',data,201,'POST',undefined,key)
  assert.equal((await call(path+'/links',data,201,'POST',undefined,key)).id,id)
  await call(other+'/links',{...data,relatedId:c.id},409)
  assert.equal((await call(other+'/links'))[0].other.id,a.id)
  assert.deepEqual(await call(path+'/entries'),[])
  assert.equal((await call(other+'/entries')).length,1)
  assert.ok(!(await pool.query('SELECT reason FROM patient_links')).rows[0].reason.includes(data.reason))
  await call(other+'/links/'+id,{reason:'Nach Prüfung getrennt'},204,'DELETE')
  const [record]=await call(path+'/links')
  assert.ok(record.removedAt)
  assert.equal(record.reason,data.reason)
  assert.equal(record.removalReason,'Nach Prüfung getrennt')
  assert.equal((await call(other+'/entries')).length,1)
})

test('Behandlungszeit ist vom Erfassungszeitpunkt getrennt und überlebt die Freigabe aus dem Entwurf',pg,async t=>{
  const {create,call,pool}=await fixture(t)
  const path='/patients/'+(await create(person)).id
  const draft={title:'Verlauf',content:'Testnotiz',treatedAt:'2020-06-01T10:30:00.000Z'}
  await call(path+'/draft',{...draft,revision:0},200,'PUT')
  assert.deepEqual(await call(path+'/draft'),{...draft,revision:1})
  await call(path+'/entries',{...draft,treatedAt:'2999-01-01T12:00:00Z'},400)
  const saved=await call(path+'/entries',{...draft,draftRevision:1},201)
  assert.equal(saved.treatedAt,draft.treatedAt)
  assert.ok(Date.parse(saved.createdAt)>Date.parse(saved.treatedAt))
  assert.ok(saved.authorId)
  assert.deepEqual(await call(path+'/entries'),[saved])
  assert.equal((await call(path+'/draft')).treatedAt,undefined)
  assert.ok(!(await pool.query('SELECT protected_data FROM chart_entries')).rows[0].protected_data.includes(draft.treatedAt))
})

test('Berliner Behandlungszeit berücksichtigt Sommerzeit und weist unklare Zeitpunkte zurück',()=>{
  assert.equal(berlinTime('2020-06-01T10:30:00.000Z'),'2020-06-01T12:30')
  assert.equal(fromBerlin('2020-06-01T12:30'),'2020-06-01T10:30:00.000Z')
  assert.throws(()=>fromBerlin('2026-03-29T02:15'))
  assert.throws(()=>fromBerlin('2026-10-25T02:15'))
})

test('Nur der geprüfte Stand darf ausgegeben werden. Teilkopie enthält keine verworfenen Inhalte oder Anlagen',pg,async t=>{
  const {create,call,login,session,url}=await fixture(t)
  const {id,firstName,lastName,birthDate}=await create(person)
  const path='/patients/'+id
  const archive=path+'/archive'
  const note=await call(path+'/entries',{title:'Intern',content:'AngabeDritter'},201)
  await call(path+'/amendments',{entryId:note.id,kind:'addendum',reason:'Drittinfo',content:'Fremdinhalt'},201)
  const file=await call(path+'/documents',samplePdf('AnlageDritter'),201)
  await call(archive+'/review',{},409)
  await call(path+'/documents/'+file.id+'/review',{decision:'release',source:'Fremdquelle',revision:file.revision,confirmed:true})
  const approve={identityChecked:true,thirdPartyChecked:true,storageChecked:true}
  const {token}=await call(archive+'/review',{})
  await call(archive,undefined,404)
  await call(archive,{...approve,identityChecked:false,token,omit:[]},400)
  await call(archive,{...approve,token,omit:['entry/'+randomUUID()]},400)
  await call(archive,{...approve,token,omit:[]},409,'POST',await login())
  await call(path+'/entries',{title:'Erlaubt',content:'SichtbarerInhalt'},201)
  await call(archive,{...approve,token,omit:[]},409)
  const review=await call(archive+'/review',{})
  assert.deepEqual(review.patient,{id,firstName,lastName,birthDate})
  const copy=await call(archive,{...approve,token:review.token,omit:['entry/'+note.id,'document/'+file.id,'contact']})
  assert.ok(copy.includes('SichtbarerInhalt') && copy.includes('"partial": true'))
  for(const name of ['Drittinfo','AngabeDritter','Fremdinhalt','Privat.pdf','AnlageDritter','Fremdquelle',person.phone,file.id,note.id]) {
    assert.ok(!copy.includes(name),name)
  }
  const original=Buffer.from(await (await requestCopy(url+archive,session)).arrayBuffer())
  for(const name of ['AngabeDritter','Fremdinhalt','AnlageDritter','Fremdquelle',person.phone]) assert.ok(original.includes(name))
})

for(const mode of ['Lesen','Konflikt','Konflikt mit Vorgangskennung']) test(
  mode+' nach Sitzungsende liefert auch bei vorheriger Datenbanksperre keine Stammdaten',pg,async t=>{
  const {create,pool,session,call}=await fixture(t)
  const {id}=await create(person)
  const lock=await pool.connect()
  try {
    await lock.query('BEGIN')
    await lock.query('LOCK TABLE patients IN ACCESS EXCLUSIVE MODE')
    const waiting=mode==='Lesen' ? call('/patients/'+id,undefined,401)
      : call('/patients/'+id,{revision:20,phone:'123'},401,'PATCH',session,mode==='Konflikt' ? undefined : randomUUID())
    let blocked=false
    for(let i=0;i<200 && !blocked;i++){
      blocked=!!(await lock.query("SELECT 1 FROM pg_locks WHERE relation='patients'::regclass AND NOT granted")).rowCount
      if(!blocked) await new Promise(resolve=>setTimeout(resolve,10))
    }
    assert.ok(blocked)
    await lock.query('DELETE FROM sessions WHERE session_id=$1',[session['X-OpenHealth-Session']])
    await lock.query('COMMIT')
    assert.deepEqual(Object.keys(await waiting),['error'])
  } finally {await lock.query('ROLLBACK');lock.release()}
})
