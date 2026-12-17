import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { asDate, calendarDate, plusMonths } from '../../../../shared/dates'
import { monthGrid } from '@/schedule'
import { cn } from '@/lib/utils'
import { Button } from './button'

type Props = {
  value: string
  onChange: (day: string) => void
  highlighted?: string[]
  popup?: boolean
  locale?: 'de-DE' | 'en-GB'
}

export function Calendar({ value, onChange, highlighted = [], popup, locale = 'de-DE' }: Props) {
  const [month, setMonth] = useState(value)
  const today = calendarDate()
  const german = locale === 'de-DE'
  const weekdays = german ? ['Mo','Di','Mi','Do','Fr','Sa','So'] : ['Mo','Tu','We','Th','Fr','Sa','Su']
  const fullDate = new Intl.DateTimeFormat(locale, {dateStyle:'full', timeZone:'UTC'})
  return <section data-slot="calendar" className={cn('mini-calendar', popup && 'popup')}
    aria-label={german ? 'Datum wählen' : 'Choose date'}>
    <div className="mini-title">
      <b aria-live="polite">{asDate(month).toLocaleDateString(locale, {month:'long', year:'numeric', timeZone:'UTC'})}</b>
      <Button variant="ghost" size="icon-xs" aria-label={german ? 'Einen Monat zurück' : 'Previous month'}
        onPress={() => setMonth(plusMonths(month, -1))}><ChevronLeft/></Button>
      <Button variant="ghost" size="icon-xs" aria-label={german ? 'Einen Monat weiter' : 'Next month'}
        onPress={() => setMonth(plusMonths(month, 1))}><ChevronRight/></Button>
    </div>
    <div className="mini-grid tw:grid tw:grid-cols-[repeat(7,1fr)] tw:items-center tw:gap-y-[3px] tw:text-[12px] tw:tabular-nums">
      {weekdays.map(day => <span key={day}>{day}</span>)}
      {monthGrid(month).map(day => <Button variant="plain" key={day} aria-label={fullDate.format(asDate(day))}
        aria-current={day === today ? 'date' : undefined} aria-pressed={day === value}
        className={cn(day.slice(0,7) !== month.slice(0,7) && 'other', highlighted.includes(day) && 'week',
          highlighted.at(-1) === day && 'last', highlighted[0] === day && 'first', day === value && 'selected')}
        onPress={() => onChange(day)}><span>{Number(day.slice(-2))}</span></Button>)}
    </div>
  </section>
}
