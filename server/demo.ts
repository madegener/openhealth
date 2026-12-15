import { randomUUID } from 'node:crypto'
import { appointmentTypes, type Appointment, type ChartEntry, type Patient, type User } from '../shared/types.js'
import { calendarDate, clock, localTime, monday, plusDays } from '../shared/dates.js'

const names = [
  'Laura Wagner', 'Max Berger', 'Julia Neumann', 'Lukas Braun', 'Marie Fischer',
  'Tobias Klein', 'Clara Schmidt', 'Jonas Wolf', 'Sophie Müller', 'Felix König',
  'Lisa Becker', 'Paul Schneider', 'Hannah Weber', 'Tom Winter', 'Lena Hoffmann',
  'Emil Schwarz', 'Nora Richter', 'Finn Lange', 'Elisa Roth', 'Moritz Krause',
  'Sarah Brandt', 'Anton Keller', 'Mia Lehmann', 'Simon Koch', 'Emma Keller',
  'Ben Krüger', 'Nina Schuster', 'Daniel Böhm', 'Leonie Scholz', 'Jan Lorenz',
  'Mara Vogel', 'Tim Kühn', 'Jana Peters', 'Oskar Huber', 'Lea Werner',
  'Fatima Yilmaz', 'David Nguyen', 'Alex Nowak', 'Aylin Özdemir', 'Amira Ali',
]

// Minutes after midnight, duration, index of the appointment category.
const plan: [number, number, number][][] = [
  [[480,60,0],[570,45,2],[630,60,3],[735,30,4],[810,60,1],[900,45,2],[975,30,0]],
  [[510,45,1],[570,60,0],[675,45,2],[765,60,3],[840,45,0],[930,30,4],[990,60,1]],
  [[480,45,2],[555,60,3],[645,30,4],[705,60,0],[810,45,1],[885,60,2],[975,45,0]],
  [[525,60,0],[600,45,1],[660,60,2],[765,45,4],[855,60,3],[945,45,0],[1020,30,5]],
  [[480,60,3],[570,45,2],[645,60,0],[735,45,1],[810,30,4],[885,45,0]],
]
export function demoData(users: User[]) {
  const today = calendarDate()
  const patients: Patient[] = names.map((name, i) => {
    const [firstName, lastName] = name.split(' ')
    return {
      id: randomUUID(), revision: 1, firstName, lastName,
      birthDate: plusDays('1954-01-03', (i * 3623 + 12500) % 20000),
      phone: '030 23125' + String(100 + i),
      address: 'Beispielweg ' + (i + 1) + ', 10115 Berlin',
      insurance: ['Gesetzlich', 'Privat', 'Selbstzahler', 'Gesetzlich'][i % 4],
      email: 'person' + (i + 1) + '@example.invalid',
    }
  })
  const appointments: Appointment[] = []
  for (let week = -2; week <= 3; week++) {
    for (let day = 0; day < 5; day++) {
      const date = plusDays(monday(today), 7 * week + day)
      const slots = plan[(day + week + 5) % 5]
      slots.forEach(([start, duration, category], slot) => {
        const idx = (day * 7 + slot + (week + 4) * 10) % patients.length
        const clinician = category === 2 ? 1 : (slot + day) % 2 === 0 ? 0 : 2
        const end = clock(start + duration)
        appointments.push({
          id: randomUUID(), revision: 1, date, start: clock(start), end,
          patientId: patients[idx].id, userId: users[clinician].id,
          type: appointmentTypes[category], room: 'Raum ' + (clinician + 1),
          status: date < today || (date === today && end <= localTime()) ? 'completed' : 'planned',
          notes: idx % 6 === 1 ? 'Bitte aktuelle Unterlagen zum Termin mitbringen.' : '',
        })
      })
    }
  }
  const entries: ChartEntry[] = patients.map((patient, index) => ({
    id: randomUUID(), patientId: patient.id, authorId: users[0].id, authorName: users[0].name,
    createdAt: plusDays(today, -10 - index) + 'T08:30:00Z',
    title: 'Erstgespräch',
    content: 'Aufnahmegespräch geführt und Vorunterlagen gemeinsam durchgesehen. Folgetermin zur Besprechung vereinbart.',
  }))
  return { patients, appointments, entries }
}
