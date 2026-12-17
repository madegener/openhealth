import { useState } from 'react'
import { Navigation } from '@/components/ui/navigation'
import { Button } from '@/components/ui/button'

export default function Sections() {
  const [page, navigate] = useState('Rooms')
  return <Navigation aria-label="Workspace sections" keyboard>
    {['Rooms', 'Equipment', 'Hours'].map(name =>
      <Button key={name} variant="plain" aria-current={page === name ? 'page' : undefined}
        onPress={() => navigate(name)}>{name}</Button>)}
  </Navigation>
}
