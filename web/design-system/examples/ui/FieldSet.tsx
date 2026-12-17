import { useState } from 'react'
import { FieldSet, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export default function RoomSetup() {
  const [locked, setLocked] = useState(true)
  return <>
    <FieldSet disabled={locked}>
      <legend>Room setup</legend>
      <Label>Seats<Input type="number" min={1} defaultValue={3}/></Label>
    </FieldSet>
    <Button variant="outline" onPress={() => setLocked(!locked)}>{locked ? 'Unlock' : 'Lock'}</Button>
  </>
}
