import { useState } from 'react'
import { CalendarDays, House } from 'lucide-react'
import { Navigation, Sidebar } from '@/components/ui/navigation'
import { Button } from '@/components/ui/button'

export default function Workspace() {
  const [home, goHome] = useState(true)
  return <Sidebar aria-label="Example sidebar">
    <div className="side-content">
      <Navigation aria-label="Example pages" keyboard>
        <Button variant="plain" aria-current={home ? 'page' : undefined}
          onPress={() => goHome(true)}><House/>Home</Button>
        <Button variant="plain" aria-current={!home ? 'page' : undefined}
          onPress={() => goHome(false)}><CalendarDays/>Schedule</Button>
      </Navigation>
    </div>
  </Sidebar>
}
