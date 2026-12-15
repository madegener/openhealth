import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const load=async():Promise<{administer:(args:string[])=>Promise<string>}> =>
  import(new URL('../scripts/keycloak-admin.mjs',import.meta.url).href)

async function fixture(t:TestContext) {
  const {administer}=await load()
  const tmp=mkdtempSync(join(tmpdir(),'oh-kc-ops-'))
  const file=join(tmp,'.env')
  const a=randomUUID(),b=randomUUID(),temp=randomUUID(),owner=randomUUID(),key=randomUUID()
  const secret=randomBytes(32).toString('hex')
  const bootstrap=randomBytes(24).toString('hex')
  const flags={issuer:true,instance:true,personal:true,recent:true,role:true,temporary:true,
    pending:false,otp:true,service:false,endSessions:true,allowDelete:true}
  const actions:string[]=[]
  let enabled=true,removed=false,grants=0
  const master='master/users/'+temp
  const user='openhealth/users/'+owner
  const server=createServer((req,res)=>{
    const send=(obj:unknown)=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(obj))
    const path=req.url!.replace('/admin/realms/','')
    if(path.endsWith('/.well-known/openid-configuration')) return send({issuer:(flags.issuer?origin:'https://wrong.invalid')+path.split('/.well-known/')[0]})
    if(path.endsWith('/token')) {
      grants++
      return send({access_token:'synthetic'})
    }
    if(req.headers.authorization!=='Bearer synthetic') return res.writeHead(403).end()
    if(req.method!=='GET') {
      actions.push(req.method+' '+path)
      if(!flags.allowDelete && req.method==='DELETE')return res.writeHead(403).end()
      if(req.method==='PUT' && path===user) enabled=false
      if(req.method==='DELETE' && path===user+'/credentials/'+key) removed=true
      return res.writeHead(204).end()
    }
    if(path===user)return send({id:flags.instance?owner:a,enabled,username:flags.service?'service-account-x':'test'})
    if(path===user+'/credentials')return send(removed?[]:[{type:'webauthn',id:key}])
    if(path===user+'/sessions')return send(flags.endSessions?[]:[{id:'one'}])
    if(path.startsWith('openhealth/clients?'))return send([{id:key,clientId:'openhealth'}])
    if(path.endsWith('/client-secret')) return send({value:secret})
    const bootstrapUser={id:temp,username:'bootstrap',attributes:{is_temporary_admin:[String(flags.temporary)]}}
    if(path.startsWith('master/users?'))return send([bootstrapUser])
    if(path===master)return send(bootstrapUser)
    for(const uid of [a,b]) {
      const prefix='master/users/'+uid
      if(path===prefix)return send({id:uid,enabled:true,firstName:'Test',lastName:uid,
        email:(flags.personal?uid:'common')+'@example.invalid',requiredActions:flags.pending?['UPDATE_PASSWORD']:[]})
      if(path===prefix+'/role-mappings/realm')return send(flags.role?[{name:'admin',clientRole:false}]:[])
      if(path===prefix+'/credentials')return send([{type:'password'},...flags.otp?[{type:'otp',createdDate:Date.now()-40000}]:[]])
      if(path===prefix+'/sessions')return send([{userId:uid,start:Date.now()-(flags.recent?1000:720000),
        clients:{security:'security-admin-console'}}])
    }
    return res.writeHead(404).end()
  }).listen(0,'127.0.0.1')
  t.after(()=>{server.close();rmSync(tmp,{recursive:true,force:true})})
  await once(server,'listening')
  const port=(server.address() as AddressInfo).port
  const origin='http://127.0.0.1:'+port
  const source=['SEED_DEMO=false','KEYCLOAK_PORT='+port,'OIDC_ADMIN_SUB='+owner,'OIDC_CLIENT_SECRET='+secret,
    'OIDC_MANAGEMENT_SECRET='+randomBytes(32).toString('hex'),'KC_BOOTSTRAP_ADMIN_USERNAME=bootstrap',
    'KC_BOOTSTRAP_ADMIN_PASSWORD='+bootstrap,''].join('\n')
  writeFileSync(file,source,{mode:0o600})
  const read=()=>readFileSync(file,'utf8')
  const run=(...args:string[])=>administer([args[0],file,...args.slice(1)])
  return {a,b,temp,owner,key,file,flags,actions,source,read,run,grants:()=>grants,
    retire:()=>run('retire',a,b,temp,'--confirm-retirement'),lost:()=>run('lost',owner,key,'--confirm-lock')}
}

test('Keycloak-Betrieb lehnt falsche Instanz, Demo, offene Dateirechte und falsche UUIDs vor Änderungen ab',async t=>{
  const {file,source,read,flags,retire,lost,run,a,temp,owner,actions,grants}=await fixture(t)
  chmodSync(file,0o644)
  await assert.rejects(retire())
  chmodSync(file,0o600)
  writeFileSync(file,source.replace('SEED_DEMO=false','SEED_DEMO=true'))
  await assert.rejects(lost())
  writeFileSync(file,source)
  await assert.rejects(run('retire',a,a,temp,'--confirm-retirement'))
  await assert.rejects(run('lost',owner,'../other','--confirm-lock'))
  flags.issuer=false
  await assert.rejects(retire())
  assert.equal(grants(),0)
  flags.issuer=true
  flags.instance=false
  await assert.rejects(lost())
  assert.deepEqual(actions,[])
  assert.equal(source,read())
})

test('Einrichtungskonto nur nach zwei persönlichen frischen Admin-Sitzungen mit OTP ablösen',async t=>{
  const {a,b,temp,owner,run,retire,source,read,actions,flags}=await fixture(t)
  await assert.rejects(run('retire',a,b,temp))
  await assert.rejects(run('retire',a,b,owner,'--confirm-retirement'))
  for(const name of ['personal','recent','role','temporary','otp','pending'] as const) {
    flags[name]=!flags[name]
    await assert.rejects(retire(),name)
    flags[name]=!flags[name]
  }
  assert.ok((await run('status',a,b)).includes(temp))
  assert.deepEqual(actions,[])
  flags.allowDelete=false
  await assert.rejects(retire())
  assert.equal(read(),source)
  flags.allowDelete=true
  await retire()
  assert.equal(read(),source.replace(/KC_BOOTSTRAP_ADMIN_PASSWORD=.+/,'KC_BOOTSTRAP_ADMIN_PASSWORD=retired'))
  await assert.rejects(retire())
  assert.deepEqual(actions,['DELETE master/users/'+temp,'DELETE master/users/'+temp])
})

test('Geräteverlust belässt Konto gesperrt und entfernt nur den geprüften Faktor nach Sitzungsende',async t=>{
  const {run,lost,owner,temp,key,flags,actions}=await fixture(t)
  const path='openhealth/users/'+owner
  await assert.rejects(run('lost',owner,temp,'--confirm-lock'))
  await assert.rejects(run('lost',owner,key))
  flags.service=true
  await assert.rejects(lost())
  assert.deepEqual(actions,[])
  flags.service=false
  flags.endSessions=false
  await assert.rejects(lost())
  assert.deepEqual(actions,['PUT '+path,'POST '+path+'/logout'])
  flags.endSessions=true
  await lost()
  assert.deepEqual(actions.slice(2),['PUT '+path,'POST '+path+'/logout','DELETE '+path+'/credentials/'+key])
  assert.deepEqual(JSON.parse(await run('devices',owner)),{userId:owner,enabled:false,devices:[]})
})
