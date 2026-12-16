import { asDate, calendarDate, clock, monday, plusDays } from '../../shared/dates'
import { initialPractice, taskEvents, type TaskEvent } from '../../shared/practice'
import { fromBerlin } from '../../shared/records'
import type { DeskTask } from '../../shared/desk'
import type { Appointment, ChartEntry, Patient, User } from '../../shared/types'
import { intakes } from './demo-intakes'
import { practices, type DemoForm, type Specialty } from './demo-cases'

export type DemoDocument = DemoForm & {
  id: string
  patient: Patient
  author: User
  createdAt: string
  filename: string
}

export function documentPreview(doc: DemoDocument) {
  const { patient, createdAt, title, source, fields } = doc
  const date = (value: string) => value.slice(0, 10).split('-').reverse().join('.')
  return {
    title, source, fields, date: date(createdAt),
    person: patient.firstName + ' ' + patient.lastName + ' · geb. ' + date(patient.birthDate),
  }
}

export type DemoPreview = ReturnType<typeof documentPreview>

export function previewLines(doc: DemoDocument) {
  const { title, source, person, date, fields } = documentPreview(doc)
  return [title, source, person, date, ...fields.map(([label, text]) => label + ' · ' + text)]
}

const plans = {
  physiotherapie: { starts: [480, 520, 600, 670, 790, 890, 540, 620, 760, 870], minutes: 30, weeks: [-2, -1, 0, 1, 2, 3] },
  psychotherapie: { starts: [480, 540, 630, 780, 840, 960, 540, 600, 780, 900], minutes: 50, weeks: [-2, -1, 0, 1] },
  hausarztpraxis: { starts: [480, 500, 530, 580, 610, 700, 840, 890, 560, 660], minutes: 20, weeks: [-4, -1, 0] },
}

export function practiceData(specialty: Specialty, today = calendarDate()) {
  const profile = practices[specialty]
  const plan = plans[specialty]
  const practice = {
    ...initialPractice, name: profile.name, phone: '030 0000 201',
    email: 'empfang@' + specialty + '.example.invalid',
    locations: [{ ...initialPractice.locations[0], address: 'Beispielallee 17, 10115 Berlin', rooms: profile.rooms }],
  }
  const users: User[] = profile.team.map((name, i) => ({
    name, id: specialty + '-' + i, email: 'team' + (i + 1) + '@example.invalid',
    role: i === 0 ? 'admin' : 'practitioner', active: true, canTreat: true,
    roles: i === 0 ? ['admin','practitioner'] : ['practitioner'],
    roleNames: i === 0 ? ['Praxisleitung','Behandlung'] : ['Behandlung'], keycloakId: 'demo-' + i,
  }))
  // The directory shows the practice owner's roles. The visitor only has read permissions.
  const guest: User = {
    id: users[0].id, name: users[0].name, email: users[0].email, role: 'practitioner', active: true, canTreat: true,
    permissions: ['core.calendar.read', 'core.patients.read', 'core.records.read', 'core.documents.read'],
  }

  const appointments: Appointment[] = []
  const entries: ChartEntry[] = []
  const documents: DemoDocument[] = []
  function makePatient(name: string, birthDate: string, i: number): Patient {
    const [firstName, lastName] = name.split(' ')
    return {
      id: crypto.randomUUID(), revision: 1, firstName, lastName, birthDate,
      phone: '030 0000 20' + (10 + i), email: firstName.toLowerCase() + '.' + lastName.toLowerCase() + '@example.invalid',
      address: ['Beispielweg', 'Musterallee', 'Demoplatz'][i % 3] + ' ' + (3 * i + 2) + ', 10115 Berlin',
      insurance: i % 4 === 1 ? 'Privat' : 'Gesetzlich',
    }
  }

  function addDocument(form: DemoForm, patient: Patient, author: User, createdAt: string) {
    documents.push({
      ...form, id: crypto.randomUUID(), patient, author, createdAt,
      filename: form.title.replaceAll(' ', '-') + '-' + patient.lastName + '.pdf',
    })
  }

  const patients = profile.cases.map((record, i) => {
    const patient = makePatient(record.name, record.birthDate, i)
    const staff = i % users.length
    const author = users[staff]
    const start = plan.starts[i]
    // Show an active day even at weekends. Place the other visits on nearby working days.
    const offset = Math.max(0, i - (specialty === 'hausarztpraxis' ? 7 : 5))
    const visits = plan.weeks.map((week, n): Appointment => {
      let date = plusDays(today, week * 7 + offset)
      if (week || offset) {
        while ([0, 6].includes(asDate(date).getUTCDay())) date = plusDays(date, week < 0 ? -1 : 1)
      }
      return {
        id: crypto.randomUUID(), patientId: patient.id, userId: author.id, revision: 1, date,
        start: clock(start), end: clock(start + plan.minutes), room: profile.rooms[staff],
        status: 'planned', type: n === 0 ? 'Erstgespräch' : record.type, notes: record.topic,
      }
    })
    appointments.push(...visits)
    const titles = specialty === 'physiotherapie' ? ['Erstbefund', 'Therapieverlauf']
      : specialty === 'psychotherapie' ? ['Erstgespräch', 'Einzelsitzung'] : ['Anamnese', 'Verlaufskontrolle']
    for (const n of [1, 0]) {
      const visit = visits[n]
      const createdAt = fromBerlin(visit.date + 'T' + visit.end)
      entries.push({
        id: crypto.randomUUID(), patientId: patient.id, authorId: author.id, authorName: author.name,
        createdAt, treatedAt: fromBerlin(visit.date + 'T' + visit.start),
        title: titles[n] + ' · ' + record.topic, content: n ? record.progress : record.history,
      })
      addDocument(record.forms[n], patient, author, createdAt)
    }
    return patient
  })
  // Spread new registrations across the other weekdays of the visible calendar week.
  const weekdays = Array.from({ length: 5 }, (_, i) => plusDays(monday(today), i)).filter(date => date !== today)
  intakes[specialty].forEach(([name, birthDate, concern, request], i) => {
    const patient = makePatient(name, birthDate, patients.length)
    patients.push(patient)
    const date = weekdays[i % weekdays.length]
    const slot = Math.floor(i / weekdays.length)
    const time = [480, 585, 680, 815, 965][slot] + (i % 3) * 10
    const start = clock(time), end = clock(time + plan.minutes)
    const staff = users.map((_, n) => (n + i) % users.length).find(index =>
      !appointments.some(a => a.date === date && a.userId === users[index].id && a.start < end && a.end > start))!
    const author = users[staff]
    const type = specialty === 'hausarztpraxis' ? (concern.includes('Vorsorge') ? 'Vorsorge' : 'Sprechstunde')
      : specialty === 'psychotherapie' && i % 2 ? 'Sprechstunde' : 'Erstgespräch'
    appointments.push({
      id: crypto.randomUUID(), patientId: patient.id, userId: author.id, revision: 1, date,
      start, end, room: profile.rooms[staff], status: 'planned', type, notes: concern,
    })
    const createdAt = fromBerlin(plusDays(date, -7) + 'T' + start)
    entries.push({
      id: crypto.randomUUID(), patientId: patient.id, authorId: author.id, authorName: author.name,
      title: 'Anmeldung · ' + concern, content: request, createdAt,
    })
    addDocument({ title: 'Aufnahmebogen', source: 'Selbstauskunft', fields: [
      ['Anlass', concern], ['Persönliches Anliegen', request], ['Versicherung', patient.insurance],
      ['Vereinbarter Termin', date.split('-').reverse().join('.') + ' · ' + start + ' Uhr · ' + author.name],
    ] }, patient, author, createdAt)
  })
  appointments.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const events: TaskEvent[] = ['document.created', 'chart.entry.created', 'appointment.created', 'planning.callback', 'patient.created']
  const tasks: DeskTask[] = [...profile.tasks, 'Aufnahmebogen zuordnen'].map((title, i) => ({
    id: 'task-' + i, patientId: patients[i === 4 ? profile.cases.length : i].id, title, event: events[i], source: taskEvents[events[i]],
    due: plusDays(today, [-1, 0, 0, 2, -1][i]), done: i === 4, revision: 1, notify: i === 0,
    handedFrom: i === 1 ? users[1].name : null, handedAt: i === 1 ? plusDays(today, -1) + 'T13:00:00Z' : null,
  }))
  users.push({
    id: specialty + '-empfang', name: 'Elif Neumann', email: practice.email, role: 'reception',
    roles: ['reception'], roleNames: ['Empfang'], active: true, canTreat: false, keycloakId: 'demo-empfang',
  })
  return { guest, users, practice, patients, appointments, entries, documents, tasks }
}
