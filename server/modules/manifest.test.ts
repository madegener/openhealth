import assert from 'node:assert/strict'
import { test } from 'node:test'
import { moduleManifest } from '../../shared/modules.js'
import { assertSupported, readCatalog } from './catalog.js'
import { parseEntry } from './index.js'

const physio = readCatalog().get('physiotherapy')!

test('catalog validates field identifiers, permissions, references and form structure', () => {
  assert.equal(physio.kind, 'declarative')
  const [series, session] = physio.forms
  for (const change of [
    { permissions: ['sql:read'] },
    { script: 'arbitrary-code' },
    { id: 'constructor' },
    { version: 'latest' },
    { dependencies: [{ id: physio.id, version: physio.version }] },
    { forms: [series, series] },
    { forms: [session, series] },
    { forms: [series] }, // missing reference for its count field
    { forms: [{ ...series, fields: [series.fields[0], series.fields[0]] }] },
    { forms: [{ ...series, fields: [{ ...series.fields[0], id: '__proto__' }] }] },
  ]) assert.equal(moduleManifest.safeParse({ ...physio, ...change }).success, false)
})

test('incompatible API versions and executable runtimes are metadata only', () => {
  assert.doesNotThrow(() => assertSupported(physio))
  for (const change of [{ kind: 'wasm' }, { kind: 'container' }, { apiVersion: 2 }]) {
    const item = moduleManifest.parse({ ...physio, ...change })
    assert.throws(() => assertSupported(item), { status: 409 })
  }
})

test('generic forms reject unknown fields and validate date, choice and integer limits', () => {
  const values = { title: ' Serie 1 ', prescribed: '2024-02-29', treatment: 'Krankengymnastik', units: 6 }
  const parse = (overrides: object) => parseEntry(physio, { formId: 'series', values: { ...values, ...overrides } })
  assert.equal(parse({}).fields.title, 'Serie 1')
  for (const change of [
    { title: ' ' }, { title: 'test\0text' }, { prescribed: '2025-02-29' }, { treatment: 'Unbekannt' },
    { units: '6' }, { units: 2.5 }, { units: 0 }, { units: 1000 }, { unknown: 42 },
  ]) assert.throws(() => parse(change), { status: 400 })
})

test('Katalogangaben sind begrenzt, chronologisch geordnet und können keine Prüfergebnisse vorgeben',()=>{
  const {publication}=physio
  assert.ok(publication)
  const [current,previous]=publication.changes
  for (const change of [
    {source:''},{license:'<ungültig>'},{approved:true},{origin:'bundled'},
    {changes:[]},{changes:[previous,current]},{changes:[current,current]},
    {changes:[current,{...previous,version:'1.2.0'}]},
    {changes:[current,{...previous,version:'1.0-invalid'}]},
  ]) {
    assert.equal(moduleManifest.safeParse({...physio,publication:{...publication,...change}}).success,false)
  }
  assert.equal(moduleManifest.safeParse({...physio,publication:undefined}).success,true)
  assert.equal(publication.changes[0].version,physio.version)
  assert.equal(publication.license,'AGPL-3.0-only')
})
