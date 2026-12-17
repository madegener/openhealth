import { useState } from 'react'
import { Progress } from '@/components/ui/feedback'
import { Button } from '@/components/ui/button'

export default function Checklist() {
  const [done, setDone] = useState(2)
  return <>
    <Progress aria-label="Completed checks" max={4} value={done}/>
    <span>{done} of 4</span>
    <Button variant="outline" onPress={() => setDone(done === 4 ? 0 : done + 1)}>
      {done === 4 ? 'Start over' : 'Complete check'}
    </Button>
  </>
}
