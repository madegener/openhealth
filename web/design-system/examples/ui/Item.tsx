import { useState } from 'react'
import { ItemGroup, Item } from '@/components/ui/item'
import { ChevronRight } from 'lucide-react'

export default function Rooms() {
  const [room, select] = useState('Studio 1')
  return <ItemGroup>
    <Item className="heading directory">Rooms</Item>
    {['Studio 1', 'Studio 2'].map(name =>
      <Item key={name} className="directory" onPress={() => select(name)}>
        <span>{name}</span><small>{room === name ? 'Selected' : ''}</small><ChevronRight size={16}/>
      </Item>)}
  </ItemGroup>
}
