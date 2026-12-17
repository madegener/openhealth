import { useState } from 'react'
import { FormActions } from '@/components/ui/field'
import { Button } from '@/components/ui/button'

export default function Actions() {
  const [status, setStatus] = useState('')
  return <FormActions>
    <span className="grow" role="status">{status}</span>
    <Button variant="outline" onPress={() => setStatus('Cancelled')}>Cancel</Button>
    <Button onPress={() => setStatus('Saved')}>Save</Button>
  </FormActions>
}
