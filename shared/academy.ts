// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod'
import { reserve, SeatError, type SeatState } from './reservations.js'

const capacity = z.int().min(1).max(100)
const rules = z.strictObject({ capacity, waitlist: z.boolean() })
const person = z.int().min(1).max(300)
const command = z.strictObject({
  account: z.enum(['reception-1', 'reception-2', 'treatment']),
  action: z.enum(['book', 'wait', 'cancel', 'promote']),
  person: z.union([person, z.enum(['firstWaiting', 'lastBooked'])]),
})
const result = z.enum(['Gebucht', 'Warteliste', 'Abgesagt', 'Nachgerückt', 'Abgewiesen', 'Kein Recht'])
const step = z.strictObject({
  minute: z.int().min(0).max(60 * 24 * 365),
  changes: z.array(command).min(1).max(2),
  expect: z.array(result).min(1).max(2),
  booked: z.int().min(0).max(100),
  waiting: z.int().min(0).max(300),
}).refine(row => row.changes.length === row.expect.length &&
  new Set(row.changes.map(change => change.account)).size === row.changes.length,
  'Je Änderung ein eigenes Konto und ein erwartetes Ergebnis angeben.')

export const reservationProbe = z.strictObject({
  format: z.literal('openhealth-sdk-reservations-v1'),
  synthetic: z.literal(true),
  capacity, waitlist: z.boolean(),
  initial: z.int().min(0).max(100),
  steps: z.array(step).min(1).max(100),
}).refine(p => p.initial <= p.capacity && p.steps.filter(s => s.changes.length === 2).length <= 1 &&
  p.steps.every((s, i) => !i || s.minute > p.steps[i - 1].minute),
  'Anfangsbelegung, aufsteigende Minuten und höchstens einen parallelen Schritt prüfen.')
export type ReservationProbe = z.infer<typeof reservationProbe>
type Rules = z.infer<typeof rules>

export function defaultProbe(capacity: number, waitlist = true): ReservationProbe {
  const action = waitlist ? 'wait' : 'book'
  return reservationProbe.parse({
    format: 'openhealth-sdk-reservations-v1', synthetic: true, capacity, waitlist,
    initial: capacity - 1,
    steps: [
      { minute: 0, changes: [
        { account: 'reception-1', action, person: capacity },
        { account: 'reception-2', action, person: capacity + 1 },
      ], expect: ['Gebucht', waitlist ? 'Warteliste' : 'Abgewiesen'], booked: capacity, waiting: Number(waitlist) },
      { minute: 2, changes: [{ account: 'treatment', action: 'cancel', person: 'lastBooked' }],
        expect: ['Kein Recht'], booked: capacity, waiting: Number(waitlist) },
      { minute: 3, changes: [{ account: 'reception-1', action: 'cancel', person: 'lastBooked' }],
        expect: ['Abgesagt'], booked: capacity - 1, waiting: Number(waitlist) },
      { minute: 10, changes: [waitlist
        ? { account: 'reception-2', action: 'promote', person: 'firstWaiting' }
        : { account: 'reception-2', action: 'book', person: capacity + 2 }],
        expect: [waitlist ? 'Nachgerückt' : 'Gebucht'], booked: capacity, waiting: 0 },
    ],
  })
}

// Serialisable executions of a simultaneous pair. Follow both possible
// winners until the end of the trace, including later cancellations.
function simulate(probe: ReservationProbe, runtime: typeof reserve) {
  const { capacity, waitlist } = probe
  let branches: SeatState[] = [{ booked: Array.from({ length: probe.initial }, (_, i) => String(i + 1)), waiting: [] }]
  return probe.steps.map(({ minute, changes, expect, booked, waiting }, i) => {
    const label = 'steps[' + i + '] · Minute ' + minute + ' · '
    const orders = changes.length === 1 ? [changes] : [changes, [...changes].reverse()]
    const checks: { account: string, person: string, result: string }[][] = []
    branches = branches.flatMap(start => orders.map(order => {
      let state = start
      const observed = order.map(({ account, action, person }) => {
        // Simultaneous callers selected their target in the same snapshot.
        const id = person === 'firstWaiting' ? start.waiting[0] :
          person === 'lastBooked' ? start.booked.at(-1) : String(person)
        if (!id) throw new Error(label + 'Testverweis auf eine leere Liste.')
        if (account === 'treatment') return { account, person: id, result: 'Kein Recht' }
        let next
        try {
          // Neither failed attempts nor one execution may mutate a sibling.
          next = runtime(structuredClone(state), action, id, capacity, waitlist)
        } catch (error) {
          if (!(error instanceof SeatError)) throw error
          return { account, person: id, result: 'Abgewiesen' }
        }
        state = next.state
        const all = [...state.booked, ...state.waiting]
        if (state.booked.length > capacity || new Set(all).size !== all.length || (!waitlist && state.waiting.length)) {
          throw new Error(label + 'Überbelegung, doppelte Zusage oder unzulässige Warteliste.')
        }
        return { account, person: id, result: next.status }
      })
      if (observed.map(item => item.result).sort().join() !== [...expect].sort().join() ||
          state.booked.length !== booked || state.waiting.length !== waiting) {
        throw new Error(label + 'Ergebnis weicht ab · ' + observed.map(item => item.account + ' ' + item.result).join(', ') +
          ' · Belegt ' + state.booked.length + ' · Warteliste ' + state.waiting.length)
      }
      checks.push(observed)
      return state
    }))
    return { minute, booked, waiting, checks }
  })
}

// Only the SDK's own runtime is used for imported files. Custom traces cannot
// replace the mandatory regression test. Tests may inject a broken runtime.
export function runProbe(input: unknown, config: Rules, runtime = reserve) {
  const probe = reservationProbe.parse(input)
  const { capacity, waitlist } = rules.parse(config)
  if (capacity !== probe.capacity || waitlist !== probe.waitlist) {
    throw new Error('Plätze oder Wartelistenregel passen nicht zum Manifest.')
  }
  const baseline = simulate(defaultProbe(capacity, waitlist), runtime)
  return { baseline, steps: simulate(probe, runtime) }
}

const text = z.string().trim().min(1).max(200).regex(/^[^\0]+$/)
const exercise = z.strictObject({ cancel: z.enum(['first', 'last']), feedback: text })
export const academyLesson = z.strictObject({
  format: z.literal('openhealth-academy-v1'), synthetic: z.literal(true),
  goal: text, guided: exercise, challenge: exercise,
})
export type AcademyLesson = z.infer<typeof academyLesson>
export function defaultLesson(): AcademyLesson {
  return {
    format: 'openhealth-academy-v1', synthetic: true,
    goal: 'Eine Absage bearbeiten, den Platz nach Bestätigung neu vergeben und die persönliche Rückmeldung prüfen.',
    guided: { cancel: 'first', feedback: 'Die Bildkarten haben beim Üben geholfen.' },
    challenge: { cancel: 'last', feedback: 'Für die nächste Runde wünsche ich mir einen Platz am Fenster.' },
  }
}

export function startExercise(config: Rules, lesson = defaultLesson(), challenge = false) {
  const { capacity, waitlist } = rules.parse(config)
  const { guided, challenge: variant, goal } = academyLesson.parse(lesson)
  const source = challenge ? variant : guided
  const offset = challenge ? Math.ceil((capacity + 1) / 10) * 10 : 0
  const person = (i: number) => 'Testperson ' + String(offset + i).padStart(2, '0')
  const booked = Array.from({ length: capacity }, (_, i) => person(i + 1))
  const caller = person(capacity + 1)
  return {
    capacity, waitlist, goal, challenge, feedback: source.feedback, caller,
    cancelled: booked[source.cancel === 'first' ? 0 : capacity - 1],
    seats: { booked, waiting: waitlist ? [caller] : [] },
    phase: 0, mistakes: 0,
  }
}

export type AcademyRole = 'Empfang' | 'Behandlung'
type Exercise = ReturnType<typeof startExercise>
export type AcademyAction = 'cancel' | 'confirm' | 'review'
export function attempt(current: Exercise, role: AcademyRole, action: AcademyAction, person: string) {
  const { phase, cancelled, caller, seats, capacity, waitlist } = current
  const wrong = () => ({ ...current, mistakes: current.mistakes + 1 })
  if (phase === 3) return current
  if (phase === 2) {
    if (role !== 'Behandlung' || action !== 'review' || person !== caller || !seats.booked.includes(caller)) return wrong()
    return { ...current, phase: 3 }
  }
  if (role !== 'Empfang' || (phase === 0 ? action !== 'cancel' || person !== cancelled :
    action !== 'confirm' || person !== caller)) return wrong()
  const next = reserve(seats, phase === 0 ? 'cancel' : waitlist ? 'promote' : 'book', person, capacity, waitlist)
  return { ...current, phase: phase + 1, seats: next.state }
}
