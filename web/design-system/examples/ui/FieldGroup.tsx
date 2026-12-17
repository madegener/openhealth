import { FieldGroup, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

export default function Schedule() {
  return <FieldGroup>
    <Label>From<Input type="time" defaultValue="08:30"/></Label>
    <Label>Until<Input type="time" defaultValue="09:00"/></Label>
  </FieldGroup>
}
