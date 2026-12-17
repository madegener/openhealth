import { useState } from 'react'
import { Toggle } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'

export default function StatusFilter() {
  const [status, setStatus] = useState('All')
  return <ButtonGroup aria-label="Filter by status">
    {['All', 'Open', 'Done'].map(name =>
      <Toggle key={name} variant="plain" isSelected={name === status}
        onPress={() => setStatus(name)}>{name}</Toggle>)}
  </ButtonGroup>
}
