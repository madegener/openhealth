import { useState } from 'react'
import { Toggle } from '@/components/ui/button'
import { Star } from 'lucide-react'

export default function Favorite() {
  const [selected, select] = useState(false)
  return <Toggle isSelected={selected} onChange={select} className={selected ? 'filtered' : ''}><Star size={16}/>Favorite</Toggle>
}
