import { firstOfMonth, minutes, monday, plusDays, plusMonths } from '../../shared/dates'
import { appointmentTypes, type Appointment, type AppointmentType } from '../../shared/types'

export type View = 'Tag' | 'Woche' | 'Monat'
export const tones = ['blue', 'green', 'violet', 'orange', 'pink', 'red'] as const
export const tone = (type: AppointmentType) => tones[appointmentTypes.indexOf(type)]

export function monthGrid(date: string) {
  const start = monday(firstOfMonth(date))
  const end = plusMonths(firstOfMonth(date), 1)
  const days = []
  for (let d = start; d < end || days.length % 7 !== 0; d = plusDays(d, 1)) days.push(d)
  return days
}
export function displayedDays(date: string, view: View, weekends: boolean) {
  if (view === 'Monat') return monthGrid(date)
  if (view === 'Tag') return [date]
  const start = monday(date)
  return Array.from({length: weekends || date > plusDays(start, 4) ? 7 : 5}, (_, i) => plusDays(start, i))
}

// Allocate parallel appointments to columns within each connected overlap group.
export function layout(events: Appointment[]) {
  const slots = events.map(event => ({event, column: 0, count: 1}))
    .sort((a, b) => minutes(a.event.start) - minutes(b.event.start))
  const ends: number[] = []
  let group = 0
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    const start = minutes(slot.event.start)
    if (ends.every(end => end <= start)) {
      for (let j = group; j < i; j++) slots[j].count = ends.length
      group = i
      ends.length = 0
    }
    const free = ends.findIndex(end => end <= start)
    slot.column = free === -1 ? ends.length : free
    ends[slot.column] = minutes(slot.event.end)
  }
  for (let j = group; j < slots.length; j++) slots[j].count = ends.length
  return slots
}
