import { Meter } from '@/components/ui/feedback'
import { Label } from '@/components/ui/field'

export default function Occupancy() {
  return <Label>Seats in use · 3 of 4<Meter min={0} max={4} value={3}/></Label>
}
