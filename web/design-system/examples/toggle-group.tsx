import { useState } from 'react'
import { ToggleGroup } from '@/components/ui/toggle-group'

const views = ['Day', 'Week', 'Month'] as const

export default function CalendarView() {
  const [view, setView] = useState<typeof views[number]>('Week')
  return <ToggleGroup label="Calendar view" options={views} value={view} onChange={setView}/>
}
