import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Popover } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'

export default function RoomFilter() {
  const [room, setRoom] = useState('All rooms')
  return <Popover label="Filter by room"
    button={<>{room}<ChevronDown size={16}/></>}>
    {close => ['All rooms', 'Studio 1', 'Studio 2'].map(option =>
      <Button key={option} variant="link" aria-pressed={option === room}
        onPress={() => { setRoom(option); close() }}>
        {option}{option === room && <Check aria-hidden/>}
      </Button>
    )}
  </Popover>
}
