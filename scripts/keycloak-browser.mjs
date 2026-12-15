// Separate synthetic realm and disposable Docker volumes. Never use a live .env.
import { execFileSync } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, appendFileSync, realpathSync } from 'node:fs'
import { createServer } from 'node:net'
import { administer } from './keycloak-admin.mjs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const runEnv=Object.fromEntries(['HOME','PATH','DOCKER_CONFIG','XDG_RUNTIME_DIR','LANG']
  .filter(key=>process.env[key]).map(key=>[key,process.env[key]]))
const project='oh-auth-'+randomBytes(8).toString('hex')
const bind=()=>new Promise((resolve,reject)=>{
  const socket=createServer()
  socket.once('error',reject).listen(0,'127.0.0.1',()=>resolve(socket))
})

async function fixture(work) {
  const local=execFileSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{env:runEnv,encoding:'utf8'})
  assert.ok(local.startsWith('unix://'),'Lokaler Docker-Socket benötigt')
  const cwd=mkdtempSync(join(realpathSync('/tmp'),'oh-auth-'))
  const invoke=(program,args,extra={})=>execFileSync(program,args,{cwd,env:{...runEnv,...extra},stdio:'inherit'})
  const compose=(...args)=>invoke('docker',['compose','-f','compose.yaml','-f','compose.offline-test.yaml','-p',project,...args])
  let created=false
  try {
    for(const entry of ['.dockerignore','Dockerfile','LICENSE','compose.yaml','compose.offline-test.yaml',
      'scripts/init-db.sh','scripts/setup.sh','tsconfig.json','tsconfig.server.json','tsconfig.tests.json',
      'vite.config.ts','package.json','package-lock.json','shared','web','modules','server','keycloak']) {
      cpSync(join(root,entry),join(cwd,entry),{recursive:true,filter:path=>!/(?:^|\/)(?:\.env[^/]*|node_modules|.*\.(?:dump|age|pem|key))$/.test(path)})
    }
    const a=await bind()
    const b=await bind()
    const appPort=String(a.address().port),kcPort=String(b.address().port)
    a.close()
    b.close()
    invoke('./scripts/setup.sh',[],{OPENHEALTH_PORT:appPort,KEYCLOAK_PORT:kcPort})
    const app='http://localhost:'+appPort,kc='http://localhost:'+kcPort
    const file=join(cwd,'.env')
    appendFileSync(file,'APP_ORIGIN='+app+'\nKEYCLOAK_ORIGIN='+kc+'\n')
    const config=parseEnv(readFileSync(file,'utf8'))
    assert.equal(config.SEED_DEMO,'false')
    created=true
    compose('up','--build','--wait','-d','--wait-timeout','240')
    await work({app,kc,file,config,compose})
  } finally {
    try {
      if(created) compose('down','--volumes','--rmi','local')
    } finally { rmSync(cwd,{recursive:true,force:true}) }
  }
}

function otp(secret) {
  const count=Buffer.alloc(8)
  count.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)))
  const digest=createHmac('sha1',secret).update(count).digest()
  return String((digest.readUInt32BE(digest.at(-1)&15)&0x7fffffff)%1000000).padStart(6,'0')
}
const password=()=>randomBytes(24).toString('hex')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))

async function browserProbe({app,kc,file,config,compose}) {
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true})
  const request=async (path,options={})=>fetch(kc+path,{...options,redirect:'error',signal:AbortSignal.timeout(10000)})
  async function bootstrap() {
    const grant=await request('/realms/master/protocol/openid-connect/token',{method:'POST',
      body:new URLSearchParams({client_id:'admin-cli',grant_type:'password',
        username:config.KC_BOOTSTRAP_ADMIN_USERNAME,password:config.KC_BOOTSTRAP_ADMIN_PASSWORD})})
    assert.equal(grant.status,200)
    const {access_token}=await grant.json()
    return async (path,method='GET',body)=>{
      const result=await request('/admin/realms/'+path,{method,headers:{
        Authorization:'Bearer '+access_token,'Content-Type':'application/json'},body:body && JSON.stringify(body)})
      assert.ok(result.ok,'Admin API HTTP '+result.status)
      return result.status===200 ? result.json() : result
    }
  }

  let step='Browserstart'
  async function tab() {
    const ctx=await browser.newContext({locale:'de-DE'})
    await ctx.route('**/*',route=>{
      if([app,kc].includes(new URL(route.request().url()).origin)) return route.continue()
      return route.abort()
    })
    const page=await ctx.newPage()
    page.setDefaultTimeout(15000)
    return page
  }
  async function submit(page,realm,form) {
    assert.equal(new URL(page.url()).origin,kc)
    const action=await form.getAttribute('action')
    assert.ok(action.startsWith(kc+'/realms/'+realm+'/login-actions/'))
    await form.locator('[type=submit]').first().click()
    await form.waitFor({state:'detached'})
  }
  async function signIn(page,realm,person,init=false) {
    const login=page.locator('#kc-form-login')
    await login.waitFor()
    assert.equal(new URL(page.url()).origin,kc)
    await login.locator('[name=username]').fill(person.name)
    await login.locator('[name=password]').fill(init?person.start:person.password)
    await submit(page,realm,login)
  }
  async function initialize(page,realm,person) {
    await signIn(page,realm,person,true)
    const totp=page.locator('#kc-totp-settings-form')
    const pwd=page.locator('#kc-passwd-update-form')
    for(let i=0;i<2;i++) {
      await pwd.or(totp).waitFor()
      if(await pwd.isVisible()) {
        await pwd.locator('[name=password-new]').fill(person.password)
        await pwd.locator('[name=password-confirm]').fill(person.password)
        await submit(page,realm,pwd)
      } else {
        person.secret=await totp.locator('[name=totpSecret]').inputValue()
        await totp.locator('[name=totp]').fill(otp(person.secret))
        await totp.locator('[name=userLabel]').fill('Prüfgerät')
        await submit(page,realm,totp)
      }
    }
    assert.ok(person.secret)
  }
  async function twoFactor(page,realm,person) {
    const form=page.locator('#kc-otp-login-form')
    await form.waitFor()
    // A fast restart can finish in the OTP period of the previous login.
    if(person.lastPeriod===Math.floor(Date.now()/30000)) await wait(30500-Date.now()%30000)
    person.lastPeriod=Math.floor(Date.now()/30000)
    await form.locator('[name=otp]').fill(otp(person.secret))
    await submit(page,realm,form)
  }
  try {
    const practice={name:'admin@openhealth.local',id:config.OIDC_ADMIN_SUB,password:password(),start:config.ADMIN_PASSWORD}
    const client=await tab()
    step='Ersteinrichtung Praxis'
    await client.goto(app+'/api/v1/auth/login')
    await initialize(client,'openhealth',practice)
    await client.waitForURL(app+'/')
    console.log('Erstanmeldung mit Passwortwechsel und OTP-Einrichtung bestanden.')
    step='Browser mit virtuellem USB-Sicherheitsschlüssel'
    const tools=await client.context().newCDPSession(client)
    await tools.send('WebAuthn.enable')
    const registerDevice=async transport=>(await tools.send('WebAuthn.addVirtualAuthenticator',{options:{
      protocol:'ctap2',transport,hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,
    }})).authenticatorId
    const device=async authenticatorId=>{
      const {credentials}=await tools.send('WebAuthn.getCredentials',{authenticatorId})
      assert.equal(credentials.length,1)
      const [credential]=credentials
      assert.equal(credential.rpId,'localhost')
      return {discoverable:credential.isResidentCredential,count:credential.signCount}
    }
    const usb=await registerDevice('usb')
    client.on('dialog',dialog=>dialog.type()==='prompt'?dialog.accept('Prüfgerät'):dialog.dismiss())
    await client.goto(app+'/api/v1/auth/login?action=security-key')
    await signIn(client,'openhealth',practice)
    // Do not reuse the code consumed by OTP enrollment.
    await wait(30500-Date.now()%30000)
    await twoFactor(client,'openhealth',practice)
    const register=client.locator('#registerWebAuthn')
    await register.click()
    await client.waitForURL(app+'/')
    const usbRegistered=await device(usb)
    assert.equal(usbRegistered.discoverable,false)
    const useKey=async()=>{
      const optional=client.locator('#try-another-way')
      const confirm=client.locator('#authenticateWebAuthnButton')
      await optional.or(confirm).first().waitFor()
      if(!await confirm.isVisible()) {
        await optional.click()
        await client.getByText('Passkey',{exact:true}).first().click()
      }
      await client.waitForLoadState('load')
      await confirm.click()
    }

    step='Sicherheitsschlüssel als zweiter Faktor'
    await client.goto(app+'/api/v1/auth/login?action=passkey')
    await signIn(client,'openhealth',practice)
    await useKey()
    await register.waitFor()
    assert.ok((await device(usb)).count>usbRegistered.count)
    console.log('Virtueller USB-Schlüssel als zweiter Faktor bestätigt.')
    step='Passkey auf getrenntem virtuellem Gerät'
    await tools.send('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId:usb,enabled:false})
    const internal=await registerDevice('internal')
    await register.click()
    await client.waitForURL(app+'/')
    const passkey=await device(internal)
    assert.equal(passkey.discoverable,true)
    await client.goto(app+'/api/v1/auth/login')
    // Chromium can select the discoverable credential automatically. Only
    // click the explicit passkey action if the OTP step has not appeared.
    const otpStep=client.locator('#kc-otp-login-form')
    if(!await otpStep.waitFor({timeout:2600}).then(()=>true,()=>false)) {
      await client.locator('#authenticateWebAuthnButton').click({timeout:2500}).catch(async e=>{
        if(!await otpStep.isVisible()) throw e
      })
    }
    await otpStep.waitFor()
    assert.ok((await device(internal)).count>passkey.count)
    await wait(30500-Date.now()%30000)
    await twoFactor(client,'openhealth',practice)
    await client.waitForURL(app+'/')
    const me=async()=>(await (await client.request.get(app+'/api/v1/me',{maxRedirects:0})).json()).user
    assert.ok((await me()).roles.includes('admin'))
    console.log('Passkey ohne Kennworteingabe und zusätzliche OTP-Abfrage bestanden.')
    step='Geräteverlust und Zugriffsentzug'
    const devices=async()=>JSON.parse(await administer(['devices',file,practice.id]))
    const before=await devices()
    assert.ok(before.enabled)
    const byType=type=>before.devices.find(c=>c.type===type)?.id
    assert.ok(byType('webauthn-passwordless') && byType('webauthn') && byType('otp'))
    await assert.rejects(administer(['lost',file,practice.id,practice.id,'--confirm-lock']))
    assert.ok((await devices()).enabled)
    await administer(['lost',file,practice.id,byType('webauthn-passwordless'),'--confirm-lock'])
    const after=await devices()
    assert.equal(after.enabled,false)
    assert.deepEqual(after.devices.map(c=>c.id).sort(),[byType('otp'),byType('webauthn')].sort())
    assert.equal(await me(),null)
    console.log('Verlorener Passkey entfernt, Konto gesperrt und OpenHealth-Sitzung beendet.')

    step='Wiederzugang mit verbliebenem Sicherheitsschlüssel'
    await tools.send('WebAuthn.removeVirtualAuthenticator',{authenticatorId:internal})
    await tools.send('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId:usb,enabled:true})
    // Only the disposable realm is re-enabled by this test, never the CLI.
    await (await bootstrap())('openhealth/users/'+practice.id,'PUT',{enabled:true})
    await client.goto(app+'/api/v1/auth/login')
    await signIn(client,'openhealth',practice)
    await useKey()
    await client.waitForURL(app+'/')
    assert.ok((await me()).roles.includes('admin'))
    console.log('Wiederzugang mit verbleibendem Schlüssel im Test-Realm bestätigt.')

    step='Persönliche Master-Zugänge'
    const manager=await bootstrap()
    const role=await manager('master/roles/admin')
    const people=[]
    for(const name of ['Nord','West']) {
      const account={name:'test-'+name.toLowerCase()+'-'+randomBytes(4).toString('hex'),start:password(),password:password()}
      const result=await manager('master/users','POST',{username:account.name,
        email:account.name+'@example.invalid',emailVerified:true,enabled:true,
        firstName:'Probe',lastName:name,requiredActions:['UPDATE_PASSWORD','CONFIGURE_TOTP'],
        credentials:[{type:'password',temporary:true,value:account.start}]})
      account.id=result.headers.get('location').split('/').pop()
      await manager('master/users/'+account.id+'/role-mappings/realm','POST',[role])
      people.push(account)
    }
    const consoleUrl=kc+'/admin/master/console/'
    for(const person of people) {
      const p=await tab()
      await p.goto(consoleUrl)
      await initialize(p,'master',person)
      await p.waitForURL(consoleUrl+'**')
      await p.context().close()
    }
    await wait(30200-Date.now()%30000)
    for(const person of people) {
      const p=await tab()
      await p.goto(consoleUrl)
      await signIn(p,'master',person)
      await twoFactor(p,'master',person)
      await p.waitForURL(consoleUrl+'**')
      person.console=p
    }
    const pair=people.map(person=>person.id)
    const [temporary]=await (await bootstrap())('master/users?exact=true&username=bootstrap')
    const status=await administer(['status',file,...pair])
    assert.ok(status.includes(temporary.id))
    await assert.rejects(administer(['retire',file,pair[0],pair[0],temporary.id,'--confirm-retirement']))
    await assert.rejects(administer(['retire',file,...pair,practice.id,'--confirm-retirement']))
    console.log(await administer(['retire',file,...pair,temporary.id,'--confirm-retirement']))
    assert.equal(parseEnv(readFileSync(file,'utf8')).KC_BOOTSTRAP_ADMIN_PASSWORD,'retired')

    for(const person of people) {
      // The administrative pages each need a separate browser session.
      const current=person.console
      await current.locator('#nav-item-users').click()
      await current.locator('#toggle-id').waitFor()
    }
    step='Kontrolle zum Neustart'
    compose('up','--no-deps','--wait','-d','--wait-timeout','240','keycloak')
    compose('exec','-T','auth-db','psql','-U','keycloak','-d','keycloak','-v','ON_ERROR_STOP=1','-c',
      "DO $$ BEGIN IF EXISTS (SELECT 1 FROM user_entity u JOIN realm r ON r.id=u.realm_id WHERE r.name='master' AND u.username='bootstrap') THEN RAISE EXCEPTION 'Temporäres Konto noch vorhanden'; END IF; END $$")
    for(const person of people) {
      // Re-authenticate in fresh browser contexts after bootstrap removal.
      const p=await tab()
      await p.goto(consoleUrl)
      await signIn(p,'master',person)
      await twoFactor(p,'master',person)
      await p.waitForURL(consoleUrl+'**')
      await p.locator('#nav-item-users').click()
      await p.locator('#toggle-id').waitFor()
    }
    console.log('Temporäres Konto nach Neustart entfernt. Beide persönlichen Administratoren erneut mit OTP angemeldet.')
  } catch(error) {
    // Omit browser stacks and URLs that may contain one-time login codes.
    const line=error.stack?.match(/keycloak-browser[.]mjs:(\d+):/)?.[1]
    console.error('Fehler bei Schritt',step,'(Zeile '+(line||'?')+')')
    process.exitCode=1
  } finally {await browser.close()}
}

try {await fixture(browserProbe)}
catch {console.error('Isolierte Keycloak-Prüfung fehlgeschlagen. Lokalen Docker- und Browseraufbau prüfen.');process.exitCode=1}
