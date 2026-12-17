// SPDX-License-Identifier: AGPL-3.0-only
// One disposable, pinned Home Assistant instance. No network, host mounts,
// device access or published ports. The client sends the same method, path
// and entity as in the HTTP test. Only the test transport uses Docker stdio.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bridge,homeAssistant} from './household-bridge.mjs'

const image='ghcr.io/home-assistant/home-assistant@sha256:03c0f60f78b6957be16883a996aca11ba3b8bb9cdde4110e6f926a85cdcb2c6d'
const harness=String.raw`import http.client,json,secrets,subprocess,sys,time,urllib.parse
from pathlib import Path
from homeassistant.const import __version__
Path("/config/configuration.yaml").write_text("""
homeassistant:
  name: Lab
  latitude: 0
  longitude: 0
  elevation: 0
  unit_system: metric
  country: DE
  time_zone: Europe/Berlin
http:
  server_host: 127.0.0.1
api:
onboarding:
person:
input_boolean:
  lamp_state:
    name: Virtual lamp
input_button:
  openhealth_test_button:
    name: Virtual button
template:
  - light:
      - name: Openhealth Test Lamp
        state: "{{ is_state('input_boolean.lamp_state', 'on') }}"
        turn_on:
          action: input_boolean.turn_on
          target:
            entity_id: input_boolean.lamp_state
        turn_off:
          action: input_boolean.turn_off
          target:
            entity_id: input_boolean.lamp_state
""",encoding="utf-8")
token=""
def api(path,payload=None,form=False):
    c=http.client.HTTPConnection("127.0.0.1",8123,timeout=10)
    headers={"Content-Type":"application/x-www-form-urlencoded" if form else "application/json"}
    if token: headers["Authorization"]="Bearer "+token
    body=None if payload is None else (urllib.parse.urlencode(payload) if form else json.dumps(payload))
    try:
        c.request("GET" if body is None else "POST",path,body,headers)
        r=c.getresponse()
        data=r.read()
        if r.status not in (200,201):
            raise RuntimeError(f"{path} HTTP {r.status}")
        return json.loads(data)
    finally:
        c.close()

p=subprocess.Popen([sys.executable,"-m","homeassistant","--config","/config","--skip-pip"],
  stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    for _ in range(120):
        if p.poll() is not None: raise RuntimeError("Start failed")
        try:
            api("/api/onboarding")
            break
        except (RuntimeError,OSError): time.sleep(.5)
    else: raise RuntimeError("Onboarding timeout")
    client="http://127.0.0.1:8123/"
    setup=api("/api/onboarding/users",dict(name="Lab",username="test",password=secrets.token_urlsafe(32),client_id=client,language="en"))
    token=api("/auth/token",dict(grant_type="authorization_code",code=setup["auth_code"],client_id=client),True)["access_token"]
    for _ in range(80):
        try:
            if api("/api/states/light.openhealth_test_lamp")["state"]=="off":break
        except (RuntimeError,OSError): pass
        time.sleep(.25)
    else: raise RuntimeError("Virtual lamp not ready")
    print(json.dumps({"version":__version__}),flush=True)
    for line in sys.stdin:
        path,body=json.loads(line)
        if path not in ["/api/","/api/states/light.openhealth_test_lamp","/api/states/input_button.openhealth_test_button",
          "/api/services/input_button/press","/api/services/light/turn_on"]: raise RuntimeError("Unknown route")
        print(json.dumps(api(path,body)),flush=True)
finally:
    p.terminate()
    try: p.wait(timeout=10)
    except subprocess.TimeoutExpired: p.kill()
`

test('Haussteuerung · virtuelle Lampe und Taste einer isolierten Home-Assistant-Instanz',{timeout:150000},async t=>{
  const dir=mkdtempSync(join(tmpdir(),'oh-ha-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const child=spawn('docker',['run','--rm','--pull','never','-i','--network','none','--read-only',
    '--cap-drop','ALL','--security-opt','no-new-privileges','--tmpfs','/tmp:rw,size=128m',
    '--tmpfs','/config:rw,size=128m','--entrypoint','python',image,'-u','-c',harness],
    {stdio:['pipe','pipe','inherit']})
  const done=once(child,'close')
  t.after(async()=>{child.stdin.end();await done})
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  async function read() {
    const line=await lines.next()
    assert.ok(!line.done,'Die isolierte Testinstanz ist nicht verfügbar.')
    return JSON.parse(line.value)
  }
  async function request(path,body) {
    child.stdin.write(JSON.stringify([path,body])+'\n')
    return read()
  }
  const {version}=await read()
  const light='light.openhealth_test_lamp',ack='input_button.openhealth_test_button'
  const channel=randomUUID(),id=randomUUID()
  const paths=[join(dir,'mapping.json'),join(dir,'plan.json')]
  const at=new Date(Date.now()+1200).toISOString()
  writeFileSync(paths[0],JSON.stringify({format:'openhealth-mapping-v1',synthetic:true,mappings:[{channel,light,ack}]}))
  writeFileSync(paths[1],JSON.stringify({format:'openhealth-signals-v1',synthetic:true,channel,revision:1,signals:[{id,at,light:true,button:true}]}))
  const calls=[]
  let pressed=false
  const control=homeAssistant(async(path,entity)=>{
    const body=entity?{entity_id:entity}:null
    if(body)calls.push({path,body})
    return request(path,body)
  })
  const wait=async()=>{
    if(!pressed&&calls.length&&(await request('/api/states/'+light)).state==='on'){
      await request('/api/services/input_button/press',{entity_id:ack})
      pressed=true
    }
    await delay(250)
  }
  const state=join(dir,'state')
  const shell={dir:state,paths,wait,stop:()=>Date.now()>Date.parse(at)+15000,client:()=>control}
  const {review}=await bridge(shell)
  assert.equal((await request('/api/states/'+light)).state,'off')
  await bridge({...shell,review})
  assert.deepEqual(calls,[{path:'/api/services/light/turn_on',body:{entity_id:light}}])
  assert.equal(pressed,true)
  const feedback=JSON.parse(readFileSync(join(state,'Rueckmeldung-1.json'),'utf8'))
  assert.equal(feedback.channel,channel)
  assert.deepEqual(feedback.actions,[{id,action:'ack',at:feedback.actions[0]?.at}])
  console.log('Home Assistant '+version+' · ein Lampenaufruf und eine zugeordnete Rückmeldung')
  child.stdin.end()
  assert.equal((await done)[0],0)
})
