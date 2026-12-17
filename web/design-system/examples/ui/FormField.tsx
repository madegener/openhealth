import { useState } from 'react'
import { FormField } from '@/components/form-field'
import { FieldGroup } from '@/components/ui/field'

export default function Fields() {
  const [capacity, change] = useState('0')
  return <FieldGroup>
    <FormField label="Floor" name="floor" defaultValue="2"/>
    <FormField label="Capacity" name="capacity" type="number" min={1}
      value={capacity} onChange={event => change(event.target.value)}
      error={Number(capacity) >= 1 ? undefined : 'Enter at least 1.'}/>
  </FieldGroup>
}
