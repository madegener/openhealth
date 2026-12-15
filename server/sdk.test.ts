// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { z } from 'zod'
import { moduleProbe, type ProbeEntry } from '../docs/examples/modulprobe.js'
import { moduleManifest, type ModuleEntry, type NewModuleEntry } from '../shared/modules.js'
import { assertSupported, readCatalog, readManifest } from './modules/catalog.js'
import { parseEntry } from './modules/entries.js'
import { testServer } from './testing.js'

function json(path: string) {
  const file = lstatSync(path)
  assert.ok(file.isFile() && file.size <= 256 * 1024, 'Reguläre JSON-Datei bis 256 KiB erwartet.')
  return JSON.parse(readFileSync(path, 'utf8'))
}

test('SDK · die veröffentlichten JSON-Schemata entsprechen den Validatoren', () => {
  assert.deepEqual(json('modules/manifest.schema.json'), z.toJSONSchema(moduleManifest))
  assert.deepEqual(json('docs/examples/modulprobe.schema.json'), z.toJSONSchema(moduleProbe))
})

// Authors supply two data files, never a script, an API host or credentials.
function fixture(directory: string) {
  const manifest = readManifest(directory)
  assertSupported(manifest)
  assert.ok(!readCatalog().has(manifest.id), 'Das Beispiel muss außerhalb des eingebauten Katalogs stehen.')
  assert.ok(!manifest.series && !manifest.dependencies.length, 'Die Probe erfordert unabhängige Formulare ohne Terminbezug.')
  assert.deepEqual(new Set(manifest.permissions), new Set(['entries:read', 'entries:write']))
  const probe = moduleProbe.parse(json(join(directory, 'probe.json')))
  const forms = new Set(manifest.forms.map(form => form.id))
  assert.deepEqual(new Set(probe.entries.map(entry => entry.formId)), forms, 'Jedes Formular benötigt einen gültigen Eintrag.')
  for (const { formId } of probe.invalid) assert.ok(forms.has(formId), 'Unbekanntes Formular im Negativtest.')
  return { manifest, ...probe }
}

// References are positions in the file. The actual IDs belong to one test run only.
function resolveEntry(entry: ProbeEntry, previous: {id: string, formId: string}[],
    manifest: ReturnType<typeof readManifest>): NewModuleEntry {
  const form = manifest.forms.find(f => f.id === entry.formId)!
  const values = Object.entries(entry.values).map(([fieldId, value]) => {
    if (typeof value !== 'object') return [fieldId, value]
    const target = previous[value.entry - 1]
    const field = form.fields.find(f => f.id === fieldId)
    assert.ok(target && field?.type === 'reference' && field.formId === target.formId,
      'Verweise benötigen einen vorher angelegten Eintrag des passenden Formulars.')
    return [fieldId, target.id]
  })
  return { formId: entry.formId, values: Object.fromEntries(values) }
}

function runProbe(label: string, directory: string) {
  test(label + ' · Manifest und erfundene Beispiele offline prüfen', () => {
    const { manifest, entries, invalid } = fixture(directory)
    const saved: {id: string, formId: string}[] = []
    for (const entry of entries) {
      parseEntry(manifest, resolveEntry(entry, saved, manifest))
      saved.push({ id: randomUUID(), formId: entry.formId })
    }
    for (const entry of invalid) {
      const body = resolveEntry(entry, saved, manifest)
      assert.throws(() => parseEntry(manifest, body), { status: 400 })
    }
  })

  test(label + ' · Import, Rechte, Einträge, Wiederholung und Stilllegung über API v1',
    { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt' }, async t => {
      const { manifest, entries, invalid } = fixture(directory)
      const { login, url } = await testServer(t)
      const admin = await login()
      async function call(path: string, status: number, session = admin, body?: object, operation?: string) {
        const response = await fetch(url + path, {
          method: body ? 'POST' : 'GET',
          headers: { ...session, 'content-type': 'application/json', ...(operation && { 'Idempotency-Key': operation }) },
          body: JSON.stringify(body),
        })
        const result = await response.json()
        assert.equal(response.status, status, path + ' · HTTP ' + response.status)
        return result
      }
      async function account(role: string) {
        const keycloakId = randomUUID()
        await call('/users', 201, admin, { name: role, email: role + '@example.invalid', keycloakId, role })
        return login(keycloakId)
      }
      const desk = await account('reception')
      const treatment = await account('practitioner')
      const module = '/modules/' + manifest.id
      async function record(firstName: string) {
        const person = await call('/patients', 201, desk, { firstName, lastName: 'Testfall', birthDate: '2000-05-01' })
        return module + '/patients/' + person.id + '/entries'
      }
      const first = await record('Erster')
      const other = await record('Zweiter')
      await call('/modules/import', 403, treatment, manifest)
      const preview = await call('/modules/preview', 200, admin, manifest)
      assert.deepEqual(preview, manifest)
      assert.ok(!(await call('/modules', 200)).some((item: {id: string}) => item.id === manifest.id))
      assert.equal((await call('/modules/import', 201, admin, preview)).active, false)
      await call('/modules/import', 409, admin, preview)
      await call(first, 409, treatment)
      await call(module + '/activate', 200, admin, {})
      await call(first, 403, desk)
      await call(first, 403, desk, entries[0])
      const saved: ModuleEntry[] = []
      for (const entry of entries) {
        const body = resolveEntry(entry, saved, manifest)
        if (Object.values(entry.values).some(value => typeof value === 'object')) {
          await call(other, 400, treatment, body)
        }
        const operation = randomUUID()
        const created = await call(first, 201, treatment, body, operation)
        assert.deepEqual(created.values, parseEntry(manifest, body).fields)
        assert.equal(created.moduleId, manifest.id)
        assert.equal(created.formId, entry.formId)
        assert.deepEqual(await call(first, 201, treatment, body, operation), created)
        saved.push(created)
      }
      for (const entry of invalid) await call(first, 400, treatment, resolveEntry(entry, saved, manifest))
      await call(module + '/deactivate', 200, admin, {})
      await call(first, 409, treatment)
      await call(first, 409, treatment, entries[0])
      await call(module + '/activate', 200, admin, {})
      assert.deepEqual(await call(first, 200, treatment), saved.reverse())
      assert.deepEqual(await call(other, 200, treatment), [])
    })
}

runProbe('SDK · Sprachwerkstatt', 'docs/examples/sprachwerkstatt')
if (process.env.OPENHEALTH_SDK_PROBE) runProbe('SDK · eigenes Modul', process.env.OPENHEALTH_SDK_PROBE)
