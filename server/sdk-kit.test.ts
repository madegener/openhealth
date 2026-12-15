// SPDX-License-Identifier: AGPL-3.0-only
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stringify } from 'yaml'
import { manifestHash, readManifest } from './modules/catalog.js'
import { testServer } from './testing.js'

function workspace(t: TestContext) {
  const temp = mkdtempSync(join(tmpdir(), 'openhealth-sdk-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const kit = join(temp, 'sdk')
  const cwd = join(temp, 'Eigene Module')
  mkdirSync(cwd)
  execFileSync(process.execPath, ['scripts/sdk-kit.mjs', kit])
  const invoke = (expected: number, ...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath,
      ['--no-global-search-paths', '--disallow-code-generation-from-strings', join(kit, 'sdk.cjs'), ...args],
      { cwd, env: {}, encoding: 'utf8' })
    assert.equal(status, expected, stderr || stdout)
    return JSON.parse(expected === 0 ? stdout : stderr)
  }
  return { kit, cwd,
    run: (...args: string[]) => invoke(0, ...args),
    fails: (...args: string[]) => invoke(1, ...args).error as string }
}

const id = 'spielprobe'

test('SDK · Node allein im leeren Arbeitsordner, Referenz, Rechte, YAML und geänderte Lieferung', t => {
  const { kit, cwd, run, fails } = workspace(t)
  const diagnosis = run('diagnose')
  assert.equal(diagnosis.reference.checks.length, 6)
  assert.ok(diagnosis.reserved.includes('physiotherapy'))
  assert.ok(!existsSync(join(kit, 'node_modules')))
  assert.ok(!existsSync(join(kit, 'source', 'node_modules.nosync')))
  const report = run('new', id, 'Spielprobe')
  const manifest = readManifest(join(cwd, id))
  assert.equal(manifest.explicitAccess, true)
  assert.equal(report.manifestSha256, manifestHash(manifest))
  assert.equal(report.liveApproval, false)
  assert.equal(report.independentReview, 'pending')
  assert.deepEqual(report.rights[1].requiredReferences, [id + '.set.read'])
  assert.deepEqual(report.checks.map((row: {result: string}) => row.result),
    ['accepted', 'accepted', 'rejected', 'rejected'])
  assert.deepEqual(run('probe', id), report)
  assert.equal(run('check', id).scope, 'manifest')
  assert.match(fails('new', id, 'Doppelt'), /EEXIST/)
  assert.match(fails('new', 'billing', 'Fremder Name'), /vergeben/)
  assert.match(fails('new', '../fremd', 'Pfad'), /id/)
  const yaml = join(cwd, 'beispiel')
  mkdirSync(yaml)
  writeFileSync(join(yaml, 'manifest.yaml'), stringify({ ...manifest, id: 'beispiel' }))
  assert.equal(run('check', yaml).id, 'beispiel')
  writeFileSync(join(kit, 'README.md'), 'geändert')
  assert.match(fails('diagnose'), /README.md/)
})

test('SDK · Probe weist falsche Referenzen, ungenügende Fälle und ausführbare Beilagen ab', t => {
  const { cwd, run, fails } = workspace(t)
  run('new', id, 'Spielprobe')
  const dir = join(cwd, id)
  const manifest = readManifest(dir)
  const data = join(dir, 'probe.json')
  const probe = JSON.parse(readFileSync(data, 'utf8'))
  const change = (patch: object) => writeFileSync(data, JSON.stringify({ ...probe, ...patch }))
  change({ synthetic: false })
  assert.match(fails('probe', id), /synthetic/)
  change({ invalid: [probe.entries[0]] })
  assert.match(fails('probe', id), /Negativtest/)
  change({ entries: [probe.entries[0]] })
  assert.match(fails('probe', id), /positiven Fall/)
  change({ entries: [probe.entries[1]] })
  assert.match(fails('probe', id), /Verweis/)
  change({ entries: [probe.invalid[0]] })
  assert.match(fails('probe', id), /Anzahl der Teile/)
  writeFileSync(data, Buffer.alloc(256 * 1024 + 1))
  assert.match(fails('probe', id), /256 KiB/)
  rmSync(data)
  symlinkSync(join(dir, 'manifest.json'), data)
  assert.match(fails('probe', id), /Reguläre/)
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...manifest, explicitAccess: undefined }))
  assert.match(fails('check', id), /explicitAccess/)
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...manifest, kind: 'wasm', explicitAccess: undefined }))
  assert.match(fails('check', id), /Laufzeit/)
  writeFileSync(join(dir, 'index.cjs'), 'throw Error("Fremdcode ausgeführt")')
  assert.match(fails('check', id), /nur Manifest/)
})

test('SDK · Import ohne Aktivierung, Zusatzrolle und Verweise in derselben Akte',
  { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' }, async t => {
    const { cwd, run } = workspace(t)
    const result = run('new', id, 'Spielprobe')
    const manifest = readManifest(join(cwd, id))
    const { entries } = JSON.parse(readFileSync(join(cwd, id, 'probe.json'), 'utf8'))
    const { login, url } = await testServer(t)
    const admin = await login()
    async function call(path: string, status: number, body?: object, session = admin) {
      const response = await fetch(url + path, { method: body ? 'POST' : 'GET',
        headers: { ...session, 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const data = await response.json()
      assert.equal(response.status, status, path + ' · ' + JSON.stringify(data))
      return data
    }
    async function account(roles: string[]) {
      const keycloakId = randomUUID()
      await call('/users', 201, { keycloakId, email: keycloakId + '@example.invalid', name: 'Probe', roles })
      return login(keycloakId)
    }
    async function path(firstName: string) {
      const patient = await call('/patients', 201, { firstName, lastName: 'Testfall', birthDate: '2000-05-01' })
      return '/modules/' + id + '/patients/' + patient.id + '/entries'
    }
    const first = await path('Erste')
    const second = await path('Zweite')
    assert.equal((await call('/modules/import', 201, manifest)).active, false)
    await call(first, 409)
    await call('/modules/' + id + '/activate', 200, {})
    for (const role of ['practitioner', 'reception']) await call(first, 403, undefined, await account([role]))
    const limited = await call('/roles', 201, { name: 'Spielteam', permissions: [result.rights[1].write] })
    const writer = await account([limited.id])
    await call(first, 403, entries[0], writer)
    const saved = await call(first, 201, entries[0])
    entries[1].values.spiel = saved.id
    await call(second, 400, entries[1], writer)
    await call(first, 201, entries[1], writer)
    assert.equal((await call(first, 200, undefined, writer)).length, 2)
    await call('/modules/' + id + '/deactivate', 200, {})
    await call(first, 409, undefined, writer)
  })
