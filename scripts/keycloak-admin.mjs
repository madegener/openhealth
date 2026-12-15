#!/usr/bin/env node
// Run locally on the Compose host. No secret, token, QR code or full user
// record is written to the console. The application never gets a master token.
import { randomBytes } from 'node:crypto'
import { closeSync, fsyncSync, lstatSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

class CheckError extends Error {}
function check(ok,message) {
  if (!ok) throw new CheckError(message)
}
function id(value) {
  check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value || ''),'Ungültige Kennung. Vollständige UUID aus Keycloak erforderlich.')
  return value
}
const factors = ['otp','webauthn','webauthn-passwordless']
const temporary = user=>user.attributes?.is_temporary_admin?.includes('true')

function settings(file) {
  const stat=lstatSync(file)
  check(stat.isFile() && !(stat.mode & 0o077) && stat.nlink===1 && stat.uid===process.getuid(),
        'Eigene Konfigurationsdatei mit Modus 0600 erforderlich.')
  const source=readFileSync(file,'utf8')
  const env=parseEnv(source)
  check(env.SEED_DEMO==='false','Nur für die reguläre Installation. Demo bleibt unverändert.')
  const port=Number(env.KEYCLOAK_PORT || 8080)
  check(Number.isInteger(port) && port>0 && port<=65535,'Ungültiger lokaler Port.')
  const base='http://127.0.0.1:'+port
  const issuer=env.KEYCLOAK_ORIGIN || base
  const url=new URL(issuer)
  check(url.origin===issuer && (issuer===base || issuer==='http://localhost:'+port || url.protocol==='https:'),
    'Ungültige Ausstelleradresse.')
  id(env.OIDC_ADMIN_SUB)
  return {file,source,env,issuer,base}
}

async function connection(config,master) {
  const {base,issuer,env}=config
  const realm=master?'master':'openhealth'
  const path='/realms/'+realm+'/protocol/openid-connect/token'
  // Loopback only, even when the realm advertises a public HTTPS issuer.
  const call=async (url,init={})=>{
    const response=await fetch(base+url,{...init,redirect:'error',signal:AbortSignal.timeout(10000)})
    check(response.ok,'Lokales Keycloak meldet HTTP '+response.status+'. Stand und Berechtigung vor einem erneuten Versuch prüfen.')
    return response
  }
  for(const name of master?['openhealth','master']:['openhealth']) {
    const realmPath='/realms/'+name
    const metadata=await (await call(realmPath+'/.well-known/openid-configuration')).json()
    check(metadata.issuer===issuer+realmPath,'Aussteller und Konfiguration stimmen nicht überein.')
  }
  const credentials=master ? {grant_type:'password',client_id:'admin-cli',
    username:env.KC_BOOTSTRAP_ADMIN_USERNAME,password:env.KC_BOOTSTRAP_ADMIN_PASSWORD}
    : {grant_type:'client_credentials',client_id:'openhealth-accounts',client_secret:env.OIDC_MANAGEMENT_SECRET}
  if(master) check(credentials.username && credentials.password && credentials.password!=='retired',
    'Bootstrap nicht verfügbar. Nach der Ablösung die personenbezogene Administration verwenden.')
  else check(credentials.client_secret?.length>=32,'Verwaltungsclient fehlt.')
  const grant=await (await call(path,{method:'POST',body:new URLSearchParams(credentials)})).json()
  check(typeof grant.access_token==='string' && grant.access_token,'Kein Verwaltungstoken erhalten.')
  const api=(path,method='GET',body)=>call('/admin/realms/'+path,{method,headers:{
    Authorization:'Bearer '+grant.access_token,'Content-Type':'application/json'},
    body:body && JSON.stringify(body)})
  const get=async path=>(await api(path)).json()
  const profile=await get('openhealth/users/'+env.OIDC_ADMIN_SUB)
  check(profile.id===env.OIDC_ADMIN_SUB && !profile.serviceAccountClientId,'Falsche Praxisinstanz.')
  if(master) {
    const clients=await get('openhealth/clients?clientId=openhealth')
    check(clients.length===1 && clients[0].clientId==='openhealth','Anmeldeclient nicht eindeutig.')
    const secret=await get('openhealth/clients/'+id(clients[0].id)+'/client-secret')
    check(env.OIDC_CLIENT_SECRET?.length>=32 && secret.value===env.OIDC_CLIENT_SECRET,'Falscher Anmeldeclient.')
  }
  return {get,api}
}

async function personal(get,uid) {
  const userPath='master/users/'+id(uid)
  const user=await get(userPath)
  check(user.id===uid && user.enabled && !user.serviceAccountClientId && !temporary(user) &&
    user.firstName?.trim() && user.lastName?.trim() && user.email?.trim() && !user.requiredActions?.length,
    'Persönliches, aktives Master-Konto mit abgeschlossener Ersteinrichtung erforderlich.')
  const grants=await get(userPath+'/role-mappings/realm')
  check(grants.some(role=>role.name==='admin' && !role.clientRole),'Direkte Master-Rolle admin fehlt.')
  const credentials=await get(userPath+'/credentials')
  const otp=credentials.filter(c=>c.type==='otp' && Number.isSafeInteger(c.createdDate))
  check(otp.length && credentials.some(c=>c.type==='password'),'Kennwort und Authenticator fehlen.')
  const sessions=await get(userPath+'/sessions')
  const now=Date.now()
  check(sessions.some(s=>s.userId===uid && s.start>now-10*60*1000 && s.start<=now+5000 &&
    Object.values(s.clients??{}).includes('security-admin-console') && otp.some(c=>c.createdDate<s.start)),
    'Frische Anmeldung an der Admin-Konsole nach OTP-Einrichtung erforderlich. In getrenntem Browser erneut anmelden.')
  return user.email.trim().toLowerCase()
}

// Prepare the replacement before deleting the temporary account. A crash
// after deletion can leave the old value in the file but cannot enable login.
function stage(config) {
  const {source,file}=config
  const line=/^KC_BOOTSTRAP_ADMIN_PASSWORD=[a-f0-9]{48}\r?$/gm
  check(source.match(line)?.length===1 && source.match(/^\s*(?:export\s+)?KC_BOOTSTRAP_ADMIN_PASSWORD\s*=/gm)?.length===1,
    'Bootstrap-Wert entspricht nicht der generierten Einzelzeile. Manuelle Nachprüfung nötig.')
  const tmp=file+'.'+randomBytes(12).toString('hex')+'.tmp'
  const fd=openSync(tmp,'wx',0o600)
  try {
    writeFileSync(fd,source.replace(line,'KC_BOOTSTRAP_ADMIN_PASSWORD=retired'))
    fsyncSync(fd)
  } catch(e) {unlinkSync(tmp);throw e}
  finally {closeSync(fd)}
  return tmp
}

async function retire(config,first,second,expected) {
  check(id(first)!==id(second),'Zwei unterschiedliche Master-Konten erforderlich.')
  const {api,get}=await connection(config,true)
  const found=await get('master/users?exact=true&username='+encodeURIComponent(config.env.KC_BOOTSTRAP_ADMIN_USERNAME))
  check(found.length===1 && found[0].username===config.env.KC_BOOTSTRAP_ADMIN_USERNAME && temporary(found[0]),
    'Kein eindeutig temporäres Bootstrap-Konto gefunden.')
  const target=id(found[0].id)
  check(target!==first && target!==second,'Das Einrichtungskonto ist kein zweiter Zugang.')
  if (expected) check(target===id(expected),'Kennung des temporären Kontos stimmt nicht überein.')
  const one=await personal(get,first)
  const two=await personal(get,second)
  check(one!==two,'Unabhängige persönliche Anmeldeadressen erforderlich.')
  if (!expected) return 'Zwei aktive Master-Administratoren mit OTP und frischer Sitzung geprüft. Temporäres Konto '+target+'.'
  const tmp=stage(config)
  try {
    const user=await get('master/users/'+target)
    check(user.id===target && temporary(user) && user.username===found[0].username,'Einrichtungskonto hat sich geändert.')
    check(settings(config.file).source===config.source,'Konfiguration hat sich geändert.')
    const deleted=await api('master/users/'+target,'DELETE')
    check(deleted.status===204,'Ergebnis des Löschens prüfen.')
    check(settings(config.file).source===config.source,'Einrichtungskonto gelöscht. Konfiguration inzwischen geändert. Marker prüfen.')
    renameSync(tmp,config.file)
  } finally {try {unlinkSync(tmp)} catch(e) {if(e.code!=='ENOENT')throw e}}
  return 'Temporäres Master-Konto entfernt und Bootstrap-Kennwort aus der Konfiguration entfernt. Keycloak-Container neu erstellen und Sicherung erneuern.'
}

async function device(config,uid,lost) {
  const path='openhealth/users/'+id(uid)
  const {get,api}=await connection(config,false)
  const user=await get(path)
  check(user.id===uid && !user.serviceAccountClientId && !user.username?.startsWith('service-account-'),
    'Nur persönliche Konten im Praxis-Realm sind zulässig.')
  const list=()=>get(path+'/credentials')
  const credentials=(await list()).filter(c=>factors.includes(c.type))
  if (!lost) return JSON.stringify({userId:uid,enabled:user.enabled,devices:credentials.map(c=>({
    type:c.type,id:c.id,createdDate:c.createdDate}))})
  check(credentials.some(c=>c.id===id(lost)),'Kein passendes Anmeldemittel an diesem Konto. Keine Änderung.')
  await api(path,'PUT',{enabled:false})
  await api(path+'/logout','POST')
  check((await get(path)).enabled===false && (await get(path+'/sessions')).length===0,
    'Sperrung und Sitzungsentzug vor weiterer Bearbeitung prüfen.')
  await api(path+'/credentials/'+id(lost),'DELETE')
  check(!(await list()).some(c=>c.id===lost) && (await get(path)).enabled===false,
    'Sperre und Entfernung in der Administration nachprüfen.')
  return 'Keycloak-Konto gesperrt, Sitzungen beendet und verlorenes Anmeldemittel entfernt. OpenHealth-Sperre und Wiederzugang separat prüfen.'
}

export async function administer(args) {
  const [command,file,a,b,c,confirmation]=args
  if(command==='status' && args.length===4) return retire(settings(file),a,b)
  if(command==='retire' && args.length===6 && confirmation==='--confirm-retirement') return retire(settings(file),a,b,id(c))
  if(command==='devices' && args.length===3) return device(settings(file),a)
  if(command==='lost' && args.length===5 && c==='--confirm-lock') return device(settings(file),a,id(b))
  throw new CheckError('Aufruf und Bestätigungsparameter siehe docs/keycloak-betrieb.md')
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {console.log(await administer(process.argv.slice(2)))}
  catch(error) {
    console.error(error instanceof CheckError?error.message:'Ausführung unterbrochen. Dateirechte, Erreichbarkeit und aktuellen Kontostand prüfen.')
    process.exitCode=1
  }
}
