import { useState } from 'react'
import type { useAction } from '../common'

// Escape, the backdrop and both close buttons share the same confirmation.
export function useFormDialog(action: ReturnType<typeof useAction>, dirty: boolean, close: () => void) {
  const [confirm, setConfirm] = useState(false)
  function cancel() {
    if (action.busy) return
    if (dirty && !confirm) setConfirm(true)
    else close()
  }
  function edited() {
    setConfirm(false)
    action.clear()
  }
  const warning = confirm && dirty ? 'Eingaben verwerfen? Zum Verwerfen erneut abbrechen.' : ''
  return {cancel, edited, warning}
}
