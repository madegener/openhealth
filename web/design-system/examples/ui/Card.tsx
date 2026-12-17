import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export default function RoomCard() {
  return <Card as="article">
    <Badge variant="green">Available</Badge>
    <h3>Studio 2</h3>
    <p>Ground floor · 4 seats</p>
  </Card>
}
