import { useState } from 'react'
import { Command } from '@/components/ui/command'
import { CalendarDays, UsersRound } from 'lucide-react'

export default function QuickSearch() {
  const [query, search] = useState('')
  const options = [
    {label:'Schedule', icon:CalendarDays, hint:'View', run:() => search('Schedule')},
    {label:'Team', icon:UsersRound, hint:'View', run:() => search('Team')},
  ]
  return <div className="palette">
    <Command id="quick" label="Find a view" placeholder="Find a view…"
      help="↑ ↓ to navigate · Enter to select" resultsLabel="Views" empty="No matching views"
      value={query} onChange={search}
      actions={options.filter(item => item.label.toLowerCase().includes(query.toLowerCase()))}/>
  </div>
}
