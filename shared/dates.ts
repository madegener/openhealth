/** ISO dates without a time zone. Calendar arithmetic is independent of DST. */
export function calendarDate(date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date)
}
export function localTime(date = new Date()): string {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit',
  }).format(date)
}
export const asDate = (day: string) => new Date(day + 'T00:00:00Z')
export const iso = (date: Date) => date.toISOString().slice(0, 10)
export function plusDays(day: string, days: number) {
  const d = asDate(day)
  d.setUTCDate(d.getUTCDate() + days)
  return iso(d)
}
export function monday(day: string) {
  return plusDays(day, -(asDate(day).getUTCDay() + 6) % 7)
}
export const firstOfMonth = (day: string) => day.slice(0, 7) + '-01'
export function plusMonths(day: string, months: number) {
  const d = asDate(firstOfMonth(day))
  d.setUTCMonth(d.getUTCMonth() + months + 1, 0)
  d.setUTCDate(Math.min(d.getUTCDate(), Number(day.slice(-2))))
  return iso(d)
}
export function weekNumber(day: string) {
  const thursday = asDate(plusDays(monday(day), 3))
  return 1 + Math.floor((thursday.valueOf() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 604800000)
}
export const minutes = (clock: string) => +clock.slice(0, 2) * 60 + +clock.slice(3, 5)
export const two = (n: number) => String(n).padStart(2, '0')
export const clock = (n: number) => two(Math.floor(n / 60)) + ':' + two(n % 60)
