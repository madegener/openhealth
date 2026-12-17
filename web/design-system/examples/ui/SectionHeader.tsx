import { useState } from 'react'
import { SectionHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export default function Overview() {
  const [expanded, setExpanded] = useState(false)
  return <div>
    <SectionHeader>
      <h3>Rooms</h3>
      <Button variant="link" aria-expanded={expanded} onPress={() => setExpanded(!expanded)}>
        {expanded ? 'Hide list' : 'View all'}
      </Button>
    </SectionHeader>
    {expanded && <p>Studio 1 · Studio 2</p>}
  </div>
}
