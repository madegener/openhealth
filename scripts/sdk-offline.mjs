// SPDX-License-Identifier: AGPL-3.0-only
// Entry point bundled by sdk-kit. Project inputs are declarative data only.
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { parseFile } from '../shared/portfolio-copy.ts'
import { rehearseRule, ruleSchema } from '../shared/household-rules.ts'
import { checkUpgrade, countrySchema, parseProfile, responsibilities, ruleFor } from '../shared/country-profile.ts'
import { moduleProbe } from '../docs/examples/modulprobe.ts'
import { academyLesson, attempt, reservationProbe, runProbe, startExercise } from '../shared/academy.ts'
import { moduleManifest, formPermission } from '../shared/modules.ts'
import { readManifest, assertSupported, manifestHash } from '../server/modules/catalog.ts'
import { parseEntry } from '../server/modules/entries.ts'

// The bundle's prelude restricts the server's import-time catalogue scan to
// the kit's modules/ (schema only). Resolve arguments in the caller's cwd.
process.chdir(sdkCaller)
const usage = 'node sdk.cjs diagnose | new <kennung> "<Name>" | check <Ordner> | probe <Ordner> | rule <Vorlage.json> | country <Profil.json> [Folgefassung.json]'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const print = result => console.log(JSON.stringify(result, null, 2))
function ensure(ok, message) {
  if (!ok) throw new Error(message)
}

function starter(id, name) {
  return {
    id, name, version: '0.1.0', author: 'SDK-Testteam',
    description: 'Synthetische Probe zur Ausleihe eines Spielsets.',
    publication: { source: 'Lokaler Entwurf', license: 'AGPL-3.0-only',
      changes: [{ version: '0.1.0', summary: 'Spielset und Rückgabe angelegt.' }] },
    kind: 'declarative', apiVersion: 1, dependencies: [], explicitAccess: true,
    permissions: ['entries:read', 'entries:write'],
    forms: [
      { id: 'set', name: 'Spielset', fields: [
        { id: 'titel', label: 'Bezeichnung', type: 'text', required: true },
        { id: 'teile', label: 'Anzahl der Teile', type: 'number', min: 1, max: 100, required: true },
      ] },
      { id: 'rueckgabe', name: 'Rückgabe', fields: [
        { id: 'spiel', label: 'Spielset', type: 'reference', formId: 'set', required: true },
        { id: 'tag', label: 'Rückgabetag', type: 'date', required: true },
        { id: 'zustand', label: 'Zustand', type: 'select', options: ['Vollständig', 'Unvollständig'], required: true },
      ] },
    ],
  }
}

const cases = {
  format: 'openhealth-sdk-probe-v1', synthetic: true,
  entries: [
    { formId: 'set', values: { titel: 'Wolkenpuzzle', teile: 12 } },
    { formId: 'rueckgabe', values: { spiel: { entry: 1 }, tag: '2026-03-16', zustand: 'Vollständig' } },
  ],
  invalid: [
    { formId: 'set', values: { titel: 'Wolkenpuzzle', teile: 0 } },
    { formId: 'rueckgabe', values: { spiel: { entry: 1 }, tag: '2026-02-29', zustand: 'Vollständig' } },
  ],
}

function validate(manifest) {
  assertSupported(manifest)
  ensure(!sdkReserved.includes(manifest.id), 'Kennung im Kernkatalog bereits vergeben.')
  ensure(manifest.explicitAccess && manifest.permissions.includes('entries:write'),
    'Die Werkstatt verlangt explicitAccess: true und Lese- und Schreibrechte für Einträge.')
  ensure(!manifest.dependencies.length && !manifest.forms.some(f => f.output),
    'Die Probe unterstützt nur eigenständige Formulare ohne Ausgabeaktionen.')
  ensure(manifest.publication, 'Quelle, Lizenz und Änderungsverlauf unter publication angeben.')
  return manifest
}

function readCase(directory, filename) {
  const path = join(directory, filename)
  const file = lstatSync(path)
  ensure(file.isFile() && file.size <= 256 * 1024, 'Reguläre ' + filename + ' bis 256 KiB erwartet.')
  const bytes = readFileSync(path)
  return { hash: sha(bytes), data: JSON.parse(bytes.toString('utf8')) }
}

function runCases(manifest, directory, files) {
  const { hash: probeSha256, data } = readCase(directory, 'probe.json')
  if (manifest.reservations) {
    const report = runProbe(data, manifest.reservations)
    if (!files.includes('lesson.json')) return { probeSha256, ...report }
    const lesson = readCase(directory, 'lesson.json')
    for (const challenge of [false, true]) {
      const start = startExercise(manifest.reservations, academyLesson.parse(lesson.data), challenge)
      const vacancy = attempt(start, 'Empfang', 'cancel', start.cancelled)
      const confirmed = attempt(vacancy, 'Empfang', 'confirm', start.caller)
      const reviewed = attempt(confirmed, 'Behandlung', 'review', start.caller)
      ensure(reviewed.phase === 3 && reviewed.seats.booked.length === start.capacity &&
        !reviewed.seats.waiting.length, 'Schulungsfall nicht lösbar.')
    }
    return { probeSha256, ...report, lessonSha256: lesson.hash, exercises: 2 }
  }
  const { entries, invalid } = moduleProbe.parse(data)
  const previous = []
  const checks = []
  for (const [group, list] of Object.entries({ entries, invalid })) {
    for (const [index, { formId, values }] of list.entries()) {
      const label = group + '[' + index + ']'
      const form = manifest.forms.find(f => f.id === formId)
      ensure(form, label + ' · Formular unbekannt.')
      for (const [key, value] of Object.entries(values)) {
        const field = form.fields.find(f => f.id === key)
        if (typeof value !== 'object' && (field?.type !== 'reference' || value === '')) continue
        const target = previous[value.entry - 1]
        ensure(field?.type === 'reference' && target && field.formId === target.formId,
          label + ' · Verweis erfordert einen früheren Eintrag des passenden Formulars.')
        values[key] = target.id
      }
      try {
        parseEntry(manifest, { formId, values })
      } catch (error) {
        if (error.status !== 400) throw error
        if (group === 'entries') throw new Error(label + ' · ' + error.message)
        checks.push({ label, formId, result: 'rejected' })
        continue
      }
      ensure(group === 'entries', label + ' · Negativtest wurde unerwartet angenommen.')
      previous.push({ id: randomUUID(), formId })
      checks.push({ label, formId, result: 'accepted' })
    }
  }
  ensure(manifest.forms.every(form => previous.some(row => row.formId === form.id)),
    'Jedes Formular benötigt mindestens einen positiven Fall.')
  return { probeSha256, checks }
}

function inspect(directory, probe) {
  ensure(lstatSync(directory).isDirectory(), 'Regulären Modulordner angeben.')
  const files = readdirSync(directory)
  ensure(files.every(name => ['manifest.json', 'manifest.yaml', 'manifest.yml', 'probe.json', 'lesson.json'].includes(name)),
    'Im Modulordner sind nur Manifest, probe.json und bei Platzvergabe lesson.json erlaubt.')
  const manifest = validate(readManifest(directory))
  ensure(manifest.reservations || !files.includes('lesson.json'), 'lesson.json benötigt ein Modul mit Platzvergabe.')
  const rights = manifest.forms.map(form => ({
    read: formPermission(manifest.id, form.id, 'read'),
    write: formPermission(manifest.id, form.id, 'write'),
    requiredReferences: form.fields.filter(f => f.type === 'reference' && f.required)
      .map(f => formPermission(manifest.id, f.formId, 'read')),
  }))
  return { format: 'openhealth-sdk-result-v1', sdk: sdkVersion, node: process.version,
    id: manifest.id, version: manifest.version, apiVersion: manifest.apiVersion,
    license: manifest.publication.license, manifestSha256: manifestHash(manifest), rights,
    scope: probe ? 'offline-probe' : 'manifest', ...(probe && runCases(manifest, directory, files)),
    independentReview: 'pending', liveApproval: false }
}

function loadProfile(path) {
  const file = resolve(path)
  const stat = lstatSync(file)
  ensure(stat.isFile() && stat.size <= 65536, 'Eine reguläre Landesmoduldatei bis 64 KiB angeben.')
  const bytes = readFileSync(file)
  const input = parseFile(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  return { profile: parseProfile(input), sha256: sha(bytes) }
}

function countryReport(current, previous) {
  const p = current.profile
  if (previous) checkUpgrade(previous.profile, p)
  const checks = p.tests.map(({ day }) => {
    const { version, source, code } = ruleFor(p, day)
    return { day, version, source, code }
  })
  return {
    format: 'openhealth-country-check-v1', synthetic: true, sdk: sdkVersion,
    id: p.id, country: p.country, version: p.version, sha256: current.sha256, checks,
    permissions: p.permissions, maintenance: p.maintenance,
    ...(previous && { previous: {
      version: previous.profile.version, sha256: previous.sha256,
      teamChanged: previous.profile.maintenance.team !== p.maintenance.team,
      retainedRules: previous.profile.rules.length, retainedTests: previous.profile.tests.length,
    } }),
    independentReview: 'pending', liveApproval: false,
  }
}

function countryExamples() {
  return ['de', 'xz'].flatMap(id => {
    let previous
    return ['1.0.0', '1.1.0', '1.1.1'].map(version => {
      const current = loadProfile(join(__dirname, 'beispiele', 'country', id + '-' + version + '.json'))
      ensure(current.profile.country === id.toUpperCase() && current.profile.version === version,
        'Landesbeispiel passt nicht zum Dateinamen.')
      const report = countryReport(current, previous)
      previous = current
      return report
    })
  })
}

function main([command, arg, title, ...extra]) {
  if (command === 'country' && arg && !extra.length) {
    const first = loadProfile(arg)
    print(title === undefined ? countryReport(first) : countryReport(loadProfile(title), first))
  } else if (command === 'rule' && arg && title === undefined) {
    const file = resolve(arg)
    const stat = lstatSync(file)
    ensure(stat.isFile() && stat.size <= 8192, 'Eine reguläre Regeldatei bis 8 KiB angeben.')
    const bytes = readFileSync(file)
    const input = parseFile(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    print({ ...rehearseRule(input), sha256: sha(bytes) })
  } else if (command === 'new' && arg && title && !extra.length) {
    const manifest = validate(moduleManifest.parse(starter(arg, title)))
    // The core's id rule rejects separators, dot segments and reserved names.
    mkdirSync(manifest.id, { mode: 0o700 })
    for (const [name, data] of Object.entries({ manifest, probe: cases })) {
      writeFileSync(join(manifest.id, name + '.json'), JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    }
    print(inspect(resolve(arg), true))
  } else if (['check', 'probe'].includes(command) && arg && title === undefined) {
    print(inspect(resolve(arg), command === 'probe'))
  } else if (command === 'diagnose' && arg === undefined) {
    const files = JSON.parse(readFileSync(join(__dirname, 'checksums.json'), 'utf8'))
    for (const [name, hash] of Object.entries(files)) {
      ensure(name.split('/').every(part => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(part)),
        'Ungültiger Dateiname in checksums.json.')
      ensure(sha(readFileSync(join(__dirname, name))) === hash, 'Datei weicht von der Lieferung ab: ' + name)
    }
    for (const [file, schema] of [['manifest', moduleManifest], ['modulprobe', moduleProbe],
      ['academy', academyLesson], ['reservations', reservationProbe], ['household', ruleSchema], ['country', countrySchema]]) {
      const expected = JSON.parse(readFileSync(join(__dirname, 'modules', file + '.schema.json'), 'utf8'))
      ensure(isDeepStrictEqual(expected, z.toJSONSchema(schema)), 'Abweichendes Schema für ' + file)
    }
    print({ verifiedFiles: Object.keys(files).length, reserved: sdkReserved,
      country: countryExamples(), responsibilities,
      household: rehearseRule(readCase(join(__dirname, 'beispiele'), 'abfahrtsregel.json').data),
      reference: inspect(join(__dirname, 'beispiele', 'sprachwerkstatt'), true),
      reservations: inspect(join(__dirname, 'beispiele', 'gruppenangebot'), true) })
  } else throw new Error(usage)
}

try {
  main(process.argv.slice(2))
} catch (error) {
  const message = error instanceof z.ZodError
    ? error.issues.slice(0, 5).map(issue => (issue.path.join('.') || 'Manifest oder Probe') + ' · ' +
        (issue.code === 'custom' ? issue.message : issue.code)).join('\n')
    : error instanceof SyntaxError ? 'JSON-Syntax prüfen.' : error.message
  console.error(JSON.stringify({ error: message, liveApproval: false }))
  process.exitCode = 1
}
