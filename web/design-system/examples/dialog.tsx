import { FormActions } from '@/components/ui/field'
import { useState } from 'react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

export default function RoomDetails() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return <>
    <Button onPress={() => setOpen(true)}>View room details</Button>
    {open && <Dialog title="Studio 2" closeLabel="Close" onClose={close}>
      <p>Two exercise mats and a balance ball.</p>
      <FormActions>
        <span className="grow"/>
        <Button data-focus onPress={close}>Done</Button>
      </FormActions>
    </Dialog>}
  </>
}
