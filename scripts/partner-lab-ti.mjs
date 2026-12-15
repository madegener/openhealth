// SPDX-License-Identifier: AGPL-3.0-only
// A local state machine. No messages, prescriptions, patients, endpoints or
// network APIs. Every transition uses a key generated for this simulation.
import {createPrivateKey,createPublicKey,generateKeyPairSync,randomUUID,sign,verify} from 'node:crypto'
import {lstatSync,mkdirSync,renameSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'
import {check,create,digest,hash,options,person,read} from './partner-lab-io.mjs'

const routes=new Map([
  ['kim-receive',['TEST-PRAXIS-01']],
  ['kim-send',['TEST-KIM-01','TEST-KIM-02']],
  ['epa-read',['TEST-EPA-01']],
  ['epa-write',['TEST-EPA-01']],
  ['rezept-create',['TEST-ERP-01']],
  ['rezept-cancel',['TEST-ERP-01']],
])
const operation=z.string().regex(/^TEST-VORGANG-\d{4}$/)
const request=z.strictObject({
  format:z.literal('openhealth-ti-simulation-v1'),synthetic:z.literal(true),anchor:hash,
  id:operation,action:z.enum([...routes.keys()]),person,recipient:z.string(),
}).refine(value=>routes.get(value.action)?.includes(value.recipient))
const outcome=z.enum(['approve','success','unavailable','unknown','rejected','matched','missing','stop'])
const event=z.strictObject({previous:hash,outcome,signature:z.string().regex(/^[a-f0-9]{128}$/)})
const record=z.strictObject({request,events:z.array(event).max(8)})

function keys(file) {
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const pub={format:'openhealth-ti-lab-public-v1',der:publicKey.export({format:'der',type:'spki'}).toString('hex')}
  create(file,{format:'openhealth-ti-lab-secret-v1',der:privateKey.export({format:'der',type:'pkcs8'}).toString('hex')})
  create(file+'.pub',pub)
  return {synthetic:true,anchor:digest(pub)}
}

function loadKey(file,secret) {
  const type=secret?'openhealth-ti-lab-secret-v1':'openhealth-ti-lab-public-v1'
  const {der}=read(file,z.strictObject({format:z.literal(type),der:z.string().regex(/^[a-f0-9]{64,200}$/)}),secret)
  const data={key:Buffer.from(der,'hex'),format:'der'}
  const key=secret?createPrivateKey({...data,type:'pkcs8'}):createPublicKey({...data,type:'spki'})
  check(key.asymmetricKeyType==='ed25519','Ed25519-Testschlüssel erforderlich.')
  const pub=secret?createPublicKey(key):key
  const anchor=digest({format:'openhealth-ti-lab-public-v1',der:pub.export({format:'der',type:'spki'}).toString('hex')})
  return {key,pub,anchor}
}

// Route, recipient, subject and prior events are all bound by "previous".
const message=(previous,result)=>Buffer.from(JSON.stringify(['openhealth-ti-lab-event-v1',previous,result]))
function status(file,keys) {
  check(file.request.anchor===keys.anchor,'Testschlüssel gehört nicht zum Vorgang.')
  let state='PRÜFUNG'
  let attempts=0
  for(const [index,item] of file.events.entries()) {
    const {previous,outcome:result,signature}=item
    check(previous===digest({request:file.request,events:file.events.slice(0,index)}) &&
      verify(null,message(previous,result),keys.pub,Buffer.from(signature,'hex')),'Signatur oder Reihenfolge der Testereignisse ungültig.')
    if(result==='approve') {
      check(state==='PRÜFUNG','Vorgang bereits geprüft.')
      state='FREIGEGEBEN'
    } else if(result==='stop') {
      check(['PRÜFUNG','FREIGEGEBEN','WIEDERHOLBAR'].includes(state),'Abbruch in diesem Zustand gesperrt.')
      state='ABGEBROCHEN'
    } else if(result==='matched' || result==='missing') {
      check(state==='ABGLEICH','Kein offener Abgleich.')
      state=result==='matched'?'BESTÄTIGT':'WIEDERHOLBAR'
    } else {
      check(state==='FREIGEGEBEN' || state==='WIEDERHOLBAR','Versuch gesperrt. Freigabe und letzten Status prüfen.')
      attempts++
      state={success:'BESTÄTIGT',unavailable:'WIEDERHOLBAR',unknown:'ABGLEICH',rejected:'ABGELEHNT'}[result]
    }
    if(state==='WIEDERHOLBAR' && attempts>=3) state='VERSUCHE-ERSCHÖPFT'
  }
  return {...file.request,network:false,state,attempts,sha256:digest(file),history:file.events.map(e=>e.outcome)}
}

function step(command,values,keys,path) {
  if(command==='new') {
    const data={request:request.parse({format:'openhealth-ti-simulation-v1',synthetic:true,anchor:keys.anchor,
      id:values.id,action:values.action,recipient:values.recipient,person:values.person}),events:[]}
    create(path,data)
    return status(data,keys)
  }
  const file=read(path,record,true)
  check(file.request.id===values.id,'Abweichende Vorgangskennung.')
  const before=status(file,keys)
  if(command==='status') return before
  check(values.confirm===before.sha256,'Vorgang erneut prüfen und den aktuellen Prüfwert bestätigen.')
  let result
  if(command==='approve') {
    check(values.recipient===before.recipient,'Empfänger stimmt nicht mit der geprüften Gegenstelle überein.')
    result='approve'
  } else if(command==='attempt') result=z.enum(['success','unavailable','unknown','rejected']).parse(values.result)
  else if(command==='reconcile') result=z.enum(['matched','missing']).parse(values.result)
  else result='stop'
  const signature=sign(null,message(before.sha256,result),keys.key).toString('hex')
  file.events.push({previous:before.sha256,outcome:result,signature})
  const after=status(file,keys)
  const temp=path+'.'+randomUUID()+'.tmp'
  create(temp,file)
  renameSync(temp,path)
  return after
}

export function exchangeLab(command,args) {
  if(command==='routes') {
    options(args,[])
    return {synthetic:true,recipients:Object.fromEntries(routes)}
  }
  if(command==='keys') return keys(options(args,['out']).out)
  const commands=new Map([
    ['new',['action','person','recipient']],['status',[]],['approve',['confirm','recipient']],
    ['attempt',['confirm','result']],['reconcile',['confirm','result']],['stop',['confirm']],
  ])
  check(commands.has(command),'TI-Labor kennt routes, keys, new, status, approve, attempt, reconcile und stop.')
  const values=options(args,['key','store','id',...commands.get(command)])
  const signer=loadKey(values.key,command!=='new' && command!=='status')
  const dir=lstatSync(values.store)
  check(dir.isDirectory() && !(dir.mode&0o077),'Privaten Testordner mit Modus 0700 verwenden.')
  const path=join(values.store,operation.parse(values.id)+'.json')
  const lock=path+'.lock'
  mkdirSync(lock,{mode:0o700})
  try {return step(command,values,signer,path)}
  finally {rmdirSync(lock)}
}
