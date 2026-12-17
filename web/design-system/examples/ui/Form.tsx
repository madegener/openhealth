import { useState } from 'react'
import { Form } from '@/components/ui/field'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'

export default function RoomPreview() {
  const [room, setRoom] = useState('')
  return <Form aria-label="Room preview" onSubmit={event => {
    event.preventDefault()
    setRoom(String(new FormData(event.currentTarget).get('room')))
  }}>
    <FormField name="room" as="select" label="Meeting room">
      <option>Studio 1</option><option>Studio 2</option>
    </FormField>
    <Button type="submit">Preview</Button>
    <output>{room}</output>
  </Form>
}
