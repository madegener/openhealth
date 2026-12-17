import { useState } from 'react'
import { Calendar } from '@/components/ui/calendar'

export default function DayPicker() {
  const [day, select] = useState('2026-12-17')
  return <Calendar locale="en-GB" value={day} onChange={select} popup/>
}
