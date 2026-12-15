// SPDX-License-Identifier: AGPL-3.0-only
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import {
  academyLesson, attempt, defaultLesson, defaultProbe, reservationProbe, runProbe, startExercise,
} from '../shared/academy.js'
import { reserve } from '../shared/reservations.js'

test('SDK · beide Reihenfolgen konkurrierender Anliegen und alle Folgeschritte wiederholen', () => {
  for (const capacity of [1, 4, 6, 100]) for (const waitlist of [true, false]) {
    const config = { capacity, waitlist }
    const trace = defaultProbe(capacity, waitlist)
    const before = structuredClone(trace)
    const report = runProbe(trace, config)
    assert.deepEqual(report.steps, report.baseline)
    assert.deepEqual(trace, before)
    const [race, denied, cancel, replacement] = report.steps
    assert.deepEqual(race.checks.map(order => order.map(row => row.account)), [
      ['reception-1', 'reception-2'], ['reception-2', 'reception-1'],
    ])
    for (const i of [0, 1]) {
      const [winner, loser] = race.checks[i]
      assert.equal(winner.result, 'Gebucht')
      assert.equal(loser.result, waitlist ? 'Warteliste' : 'Abgewiesen')
      assert.equal(denied.checks[i][0].result, 'Kein Recht')
      assert.equal(cancel.checks[i][0].person, winner.person)
      assert.equal(replacement.checks[i][0].person, waitlist ? loser.person : String(capacity + 2))
    }
    assert.equal(replacement.waiting, 0)
    assert.equal(replacement.booked, capacity)
  }
})

test('SDK · eigener Fall kann die Pflichtprobe auf Doppelzusagen nicht ersetzen', () => {
  const config = { capacity: 4, waitlist: true }
  const trace = defaultProbe(4)
  trace.steps = [{ minute: 5, changes: [{ account: 'reception-2', action: 'book', person: 4 }],
    expect: ['Gebucht'], booked: 4, waiting: 0 }]
  assert.equal(runProbe(trace, config).steps.length, 1)
  // This implementation overbooks only when the second desk was faster.
  const broken: typeof reserve = (state, action, id, capacity, waitlist) =>
    reserve(state, action, id, capacity + Number(state.booked.includes('5')), waitlist)
  assert.throws(() => runProbe(trace, config, broken), /Überbelegung/)
  assert.throws(() => runProbe(trace, config, (...args) => {
    const next = reserve(...args)
    return next.status === 'Warteliste' ? { ...next, status: 'Gebucht' } : next
  }), /Ergebnis weicht ab/)
  const off = defaultProbe(4, false)
  assert.throws(() => runProbe(off, { ...config, waitlist: false }, (...args) => {
    if (args[0].booked.length === 4) throw new Error('Technischer Fehler')
    return reserve(...args)
  }), /Technischer Fehler/)
})

test('SDK · beide Arbeitsplätze sagen dieselbe zuletzt gebuchte Person ab', () => {
  const trace = defaultProbe(4)
  trace.steps = [{ minute: 5, changes: [
    { account: 'reception-1', action: 'cancel', person: 'lastBooked' },
    { account: 'reception-2', action: 'cancel', person: 'lastBooked' },
  ], expect: ['Abgesagt', 'Abgewiesen'], booked: 2, waiting: 0 }]
  const [result] = runProbe(trace, { capacity: 4, waitlist: true }).steps
  assert.equal(result.checks.length, 2)
  assert.ok(result.checks.flat().every(action => action.person === '3'))
})

test('SDK · begrenzte Eingabe, Zeitfolge, Testverweise, Konten und Testregel prüfen', () => {
  const config = { capacity: 4, waitlist: true }
  const trace = defaultProbe(4)
  const [race, next] = trace.steps
  for (const invalid of [
    { capacity: 3 }, { waitlist: false }, { synthetic: false }, { code: 'throw' }, { initial: 5 },
    { steps: [race, { ...race, minute: 1 }] }, { steps: [next, race] }, { steps: [next, next] },
    { steps: [{ ...race, changes: [race.changes[0], race.changes[0]] }] },
    { steps: [{ ...race, changes: [race.changes[0], { ...race.changes[1], account: 'admin' }] }] },
    { steps: [{ ...next, changes: [{ ...next.changes[0], person: 'firstWaiting' }] }] },
    { steps: [{ ...race, waiting: 2 }] }, { steps: [{ ...race, expect: ['Gebucht', 'Gebucht'] }] },
  ]) assert.throws(() => runProbe({ ...trace, ...invalid }, config))
})

test('Academy · Rollenwechsel, Fehlversuche, Reset, andere Fälle und eigene Schulungsdaten', () => {
  const lesson = defaultLesson()
  lesson.challenge.feedback = 'Eine neue erfundene Rückmeldung.'
  for (const capacity of [1, 4, 6, 100]) for (const waitlist of [true, false]) {
    const config = { capacity, waitlist }
    const first = startExercise(config, lesson)
    const variant = startExercise(config, lesson, true)
    assert.notEqual(first.cancelled, variant.cancelled)
    assert.notEqual(first.caller, variant.caller)
    assert.equal(variant.feedback, lesson.challenge.feedback)
    for (const start of [first, variant]) {
      const before = structuredClone(start)
      const wrong = attempt(start, 'Behandlung', 'cancel', start.cancelled)
      assert.equal(wrong.mistakes, 1)
      assert.deepEqual(wrong.seats, start.seats)
      assert.equal(attempt(start, 'Empfang', 'confirm', start.caller).phase, 0)
      const open = attempt(start, 'Empfang', 'cancel', start.cancelled)
      assert.equal(open.seats.booked.length, capacity - 1)
      assert.equal(open.seats.waiting.length, Number(waitlist))
      const filled = attempt(open, 'Empfang', 'confirm', start.caller)
      assert.equal(filled.seats.booked.length, capacity)
      assert.equal(filled.seats.waiting.length, 0)
      assert.equal(attempt(filled, 'Empfang', 'review', start.caller).phase, 2)
      assert.equal(attempt(filled, 'Behandlung', 'review', start.cancelled).phase, 2)
      assert.equal(attempt(filled, 'Behandlung', 'review', start.caller).phase, 3)
      assert.deepEqual(start, before)
      assert.deepEqual(startExercise(config, lesson, start.challenge), before)
    }
  }
  assert.throws(() => startExercise({ capacity: 6, waitlist: true }, { ...lesson, goal: '' }))
})

test('SDK · eigenständige Lieferung enthält Schemata, beide Academy-Fälle und reproduzierbare Gruppenprobe', t => {
  const temp = mkdtempSync(join(tmpdir(), 'openhealth-academy-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const kit = join(temp, 'sdk')
  execFileSync(process.execPath, ['scripts/sdk-kit.mjs', kit])
  const folder = join(temp, 'gruppenangebot')
  cpSync(join(kit, 'beispiele', 'gruppenangebot'), folder, { recursive: true })
  const invoke = (expected: number, ...args: string[]) => {
    const { status, stderr, stdout } = spawnSync(process.execPath,
      ['--no-global-search-paths', '--disallow-code-generation-from-strings', join(kit, 'sdk.cjs'), ...args],
      { cwd: temp, env: {}, encoding: 'utf8' })
    assert.equal(status, expected, stderr || stdout)
    return JSON.parse(expected ? stderr : stdout)
  }
  const schema = (name: string) => JSON.parse(readFileSync(join(kit, 'modules', name + '.schema.json'), 'utf8'))
  assert.deepEqual(schema('reservations'), z.toJSONSchema(reservationProbe))
  assert.deepEqual(schema('academy'), z.toJSONSchema(academyLesson))
  const example = invoke(0, 'diagnose').reservations
  assert.deepEqual(invoke(0, 'probe', 'gruppenangebot'), example)
  assert.equal(example.exercises, 2)
  assert.equal(example.liveApproval, false)
  assert.equal(example.steps[0].checks.length, 2)
  assert.equal(example.lessonSha256, createHash('sha256').update(readFileSync(join(folder, 'lesson.json'))).digest('hex'))
  const write = (name: string, value: unknown) => writeFileSync(join(folder, name + '.json'), JSON.stringify(value))
  write('lesson', { ...defaultLesson(), script: 'throw' })
  assert.match(invoke(1, 'probe', 'gruppenangebot').error, /unrecognized_keys/)
  write('lesson', defaultLesson())
  write('probe', defaultProbe(4))
  assert.match(invoke(1, 'probe', 'gruppenangebot').error, /passen nicht/)
  write('probe', { ...defaultProbe(6), synthetic: false })
  assert.match(invoke(1, 'probe', 'gruppenangebot').error, /synthetic/)
})
