import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/field'

export default function Name() {
  return <Label>Room name<Input name="name" defaultValue="Studio 1"/></Label>
}
