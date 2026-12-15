import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { api, setSessionId } from './src/common'
import { openWorkspace, type Me, type Screen } from './src/workspaceSession'

const start = Date.UTC(2026, 11, 15, 8)
const session = {
  user: { id: 'local', name: 'Test', email: 'test@example.org', role: 'reception' as const, active: true },
  sessionId: 'original', accountUrl: '/account', idleSeconds: 120, idleUntil: new Date(start + 40000).toISOString(),
  expiresAt: new Date(start + 28800000).toISOString(),
}

function workspace(t: TestContext, response?: (url: string) => Response, settings: Extract<Me,{sessionId:string}> = session) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start })
  const window = Object.assign(new EventTarget(), { setTimeout })
  const redirects: string[] = []
  Object.assign(globalThis, { window, document: new EventTarget(), location: { replace: (url: string) => redirects.push(url) } })
  const requests: (string | null)[][] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requests.push([init.method!, url, new Headers(init.headers).get('X-OpenHealth-Session')])
    return response?.(url) ?? (url.endsWith('/me') ? Response.json(settings) : new Response(null, {status: 204}))
  })
  let finish: () => void
  const locked = new Promise<void>(resolve => { finish = resolve })
  const views: Screen[] = []
  const dispose = openWorkspace(settings, screen => {
    views.push(screen)
    if (screen && 'locked' in screen && screen.locked) finish()
  })
  assert.ok(dispose)
  t.after(() => {
    dispose()
    for (const key of ['window', 'document', 'location']) Reflect.deleteProperty(globalThis, key)
  })
  const controls = views[0]
  assert.ok(controls && 'user' in controls)
  return { window, requests, views, locked, controls, redirects }
}

test('Nur /me bleibt ohne Sitzungskennung. Prüfungen und künstliche Eingaben verlängern die Sperrfrist nicht.', async t => {
  const { window, requests, views } = workspace(t)
  window.dispatchEvent(new Event('focus'))
  window.dispatchEvent(new Event('keydown'))
  await api('/patients')
  t.mock.timers.tick(40000)
  await setImmediate()
  assert.deepEqual(views.at(-1), {locked: true})
  await assert.rejects(api('/patients'), /erneut an/)
  assert.deepEqual(requests, [
    ['GET', '/api/v1/me', null],
    ['GET', '/api/v1/patients', 'original'],
    ['POST', '/api/v1/lock', 'original'],
  ])
})

const key = () => Object.defineProperty(new Event('keydown'), 'isTrusted', { value: true })

test('Auch Aktivität und eine abweichende Geräteuhr verlängern eine Vertretung nicht', async t => {
  const server = start + 900000
  const settings = { ...session, user:{...session.user,coverageOnly:true}, serverNow:new Date(server).toISOString(),
    idleUntil:new Date(server+90000).toISOString(), expiresAt:new Date(server+3500).toISOString() }
  const { window, views, requests } = workspace(t, undefined, settings)
  t.mock.timers.tick(1000)
  window.dispatchEvent(key())
  await setImmediate()
  t.mock.timers.tick(2499)
  assert.equal(views.length,1)
  t.mock.timers.tick(1)
  await setImmediate()
  assert.deepEqual(views.at(-1),{locked:true})
  assert.deepEqual(requests.at(-1),['POST','/api/v1/lock','original'])
})

test('Eine entzogene Vertretung entfernt die geöffnete Ansicht auch ohne weitere Eingabe', async t => {
  const settings = { ...session, user:{...session.user,coverageOnly:true} }
  const { views, requests } = workspace(t, () => Response.json({user:null}), settings)
  t.mock.timers.tick(5000)
  await setImmediate()
  assert.deepEqual(requests,[['GET','/api/v1/me',null]])
  assert.deepEqual(views.at(-1),{locked:true})
  await assert.rejects(api('/tasks'), /erneut an/)
})

test('Hintergrundtab der Vertretung zeigt die Akte erst nach erneuter Sitzungsprüfung', async t => {
  const settings = { ...session, user:{...session.user,coverageOnly:true} }
  const { requests } = workspace(t, undefined, settings)
  const classList = new Set<string>()
  Object.assign(document,{hidden:true,documentElement:{classList:{add:classList.add.bind(classList),remove:classList.delete.bind(classList)}}})
  document.dispatchEvent(new Event('visibilitychange'))
  assert.ok(classList.has('coverage-await'))
  Object.assign(document,{hidden:false})
  document.dispatchEvent(new Event('visibilitychange'))
  assert.ok(classList.has('coverage-await'))
  await setImmediate()
  assert.deepEqual(requests,[['GET','/api/v1/me',null]])
  assert.equal(classList.has('coverage-await'),false)
})

test('Geänderte Formularrechte und Modulzustände erreichen eine offene Sitzung ohne neue Anmeldung', async t => {
  const current = { ...session, catalogRevision:'formular:true', user:{...session.user,permissions:['formular.bogen.read']} }
  const { window, views, controls } = workspace(t, () => Response.json(current))
  window.dispatchEvent(new Event('focus'))
  await setImmediate()
  const updated = views.at(-1)
  assert.ok(updated && 'user' in updated)
  assert.equal(updated.lock,controls.lock)
  assert.equal(updated.catalogRevision,current.catalogRevision)
  assert.deepEqual(updated.user.permissions,current.user.permissions)
  current.catalogRevision = 'formular:false'
  window.dispatchEvent(new Event('focus'))
  await setImmediate()
  const disabled = views.at(-1)
  assert.ok(disabled && 'user' in disabled)
  assert.equal(disabled.catalogRevision,current.catalogRevision)
})

test('Echte Eingaben werden gedrosselt und teilen die neue Sperrfrist mit anderen Tabs', {timeout: 2000}, async t => {
  const { window, requests, views } = workspace(t)
  const other = new BroadcastChannel('openhealth-session')
  t.after(() => other.close())
  const update = new Promise(resolve => { other.onmessage = event => resolve(event.data) })
  t.mock.timers.tick(15000)
  window.dispatchEvent(key())
  window.dispatchEvent(key())
  assert.deepEqual(await update, { type: 'activity', sessionId: 'original', deadline: start + 135000 })
  t.mock.timers.tick(40000)
  assert.equal(views.length, 1)
  assert.deepEqual(requests, [['POST', '/api/v1/activity', 'original']])
  t.mock.timers.tick(80000)
  await setImmediate()
  assert.deepEqual(views.at(-1), {locked: true})
})

test('Eingaben können die maximale Sitzungsdauer nicht verlängern', async t => {
  const { window, views } = workspace(t, undefined, { ...session, expiresAt: new Date(start + 45000).toISOString() })
  window.dispatchEvent(key())
  await setImmediate()
  t.mock.timers.tick(45000)
  await setImmediate()
  assert.deepEqual(views.at(-1), {locked: true})
})

test('Verbindungsfehler führen zu erneuter Prüfung und verschieben die Sperre nicht', async t => {
  const { window, views, requests } = workspace(t, () => { throw new Error('Offline') })
  window.dispatchEvent(new Event('focus'))
  await setImmediate()
  t.mock.timers.tick(10000)
  await setImmediate()
  assert.deepEqual(requests, Array(2).fill(['GET', '/api/v1/me', null]))
  t.mock.timers.tick(30000)
  await setImmediate()
  assert.equal(views[1], undefined)
  assert.deepEqual(requests.at(-1), ['POST', '/api/v1/lock', 'original'])
})

for (const message of [{ type: 'closed', sessionId: 'original' }, { type: 'opened', sessionId: 'another' }]) {
  test('Anderer Tab sperrt alte Ansicht sofort bei ' + message.type, {timeout: 2000}, async t => {
    const { locked, requests } = workspace(t)
    const tab = new BroadcastChannel('openhealth-session')
    t.after(() => tab.close())
    tab.postMessage(message)
    await locked
    await assert.rejects(api('/patients'), /erneut an/)
    assert.equal(requests.length, 0)
  })
}

test('Eine neue Sitzung desselben Kontos schließt alte Ansichten beim Fensterwechsel', async t => {
  const { window, views } = workspace(t, () => Response.json({...session, sessionId: 'new'}))
  window.dispatchEvent(new Event('focus'))
  await setImmediate()
  assert.deepEqual(views.at(-1), {locked: true})
})

test('Ein 401 der API entfernt die Praxisansicht', async t => {
  const { views } = workspace(t, () => Response.json({error: 'Abgelaufen'}, {status: 401}))
  await assert.rejects(api('/patients'), /Abgelaufen/)
  assert.deepEqual(views.at(-1), {locked: true})
})

test('Abmeldung entfernt die Ansicht vor der Weiterleitung zu Keycloak', async t => {
  const { controls, views, requests, redirects } = workspace(t, () => Response.json({logoutUrl: '/end-session'}))
  controls.logout()
  assert.equal(views.at(-1), undefined)
  await setImmediate()
  assert.deepEqual(requests, [['POST', '/api/v1/logout', 'original']])
  assert.deepEqual(redirects, ['/end-session'])
})

test('Wiederholung nach Verbindungsabbruch kann keine neuere Sitzung sperren', async t => {
  let offline = true
  const { controls, views, requests } = workspace(t, () => {
    if (offline) throw new Error('Offline')
    return Response.json({}, {status: 401})
  })
  controls.lock()
  assert.equal(views.at(-1), undefined)
  await setImmediate()
  const failed = views.at(-1)
  assert.ok(failed && 'retry' in failed && failed.retry)
  offline = false
  setSessionId('new')
  failed.retry()
  await setImmediate()
  assert.deepEqual(views.at(-1), {locked: true})
  assert.deepEqual(requests, Array(2).fill(['POST', '/api/v1/lock', 'original']))
})

test('Auch die Leitung bleibt nach Tabwechsel bis zur aktuellen Prüfung verdeckt',async t=>{
  const {views}=workspace(t,()=>Response.json({...session,sessionId:'nachfolge'}))
  const classes=new Set<string>()
  Object.assign(document,{hidden:true,documentElement:{classList:{add:classes.add.bind(classes),remove:classes.delete.bind(classes)}}})
  document.dispatchEvent(new Event('visibilitychange'))
  assert.ok(classes.has('coverage-await'))
  Object.assign(document,{hidden:false})
  document.dispatchEvent(new Event('visibilitychange'))
  assert.ok(classes.has('coverage-await'))
  await setImmediate()
  assert.deepEqual(views.at(-1),{locked:true})
  await assert.rejects(api('/tasks'),/erneut an/)
})
