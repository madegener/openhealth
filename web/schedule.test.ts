import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calendarDate, clock, localTime, minutes, monday, plusDays, plusMonths, weekNumber } from '../shared/dates'
import { displayedDays, layout, monthGrid } from './src/schedule'
import type { Appointment } from '../shared/types'

test('Berliner Uhrzeit, Schaltjahr, Sommerzeit und ISO-Wochen über den Jahreswechsel', () => {
  assert.equal(calendarDate(new Date('2026-03-29T22:15:00Z')), '2026-03-30')
  assert.equal(localTime(new Date('2026-03-29T01:15:00Z')), '03:15')
  assert.equal(plusDays('2026-10-25', 1), '2026-10-26')
  assert.equal(plusMonths('2024-01-31', 1), '2024-02-29')
  assert.equal(plusMonths('2026-01-01', -1), '2025-12-01')
  assert.equal(weekNumber('2027-01-01'), 53)
  assert.equal(weekNumber('2024-12-30'), 1)
  assert.equal(monday('2026-12-20'), '2026-12-14')
  for (let n = 0; n < 1440; n++) assert.equal(minutes(clock(n)), n)
})
test('Monatsraster zeigt ganze Wochen und ausgewählte Wochenendtage bleiben sichtbar', () => {
  assert.equal(monthGrid('2021-02-05').length, 28)
  const long = monthGrid('2026-03-31')
  assert.equal(long.length, 42)
  assert.equal(long[0], '2026-02-23')
  assert.equal(long.at(-1), '2026-04-05')
  assert.equal(displayedDays('2026-12-15','Woche',false).length, 5)
  assert.equal(displayedDays('2026-12-19','Woche',false).length, 7)
  assert.deepEqual(displayedDays('2026-12-15','Tag',false), ['2026-12-15'])
})
test('Gleichzeitige Behandlungen teilen Spalten. Nach dem letzten Konflikt gilt wieder die gesamte Breite.', () => {
  function event(start: string, end: string) { return {start, end} as Appointment }
  const slots = layout([
    event('09:30','09:45'), event('08:00','09:00'), event('08:45','09:15'),
    event('08:30','08:50'), event('09:00','09:30'),
  ])
  assert.deepEqual(slots.map(s => [s.column,s.count]), [[0,3],[1,3],[2,3],[0,3],[0,1]])
  assert.deepEqual(layout([]), [])
})
