import { useState } from 'react'
import type { useAction } from '../common'

// Escape, the backdrop and both close buttons share the same confirmation.
export function useFormDialog(action: ReturnType<typeof useAction>, dirty: boolean, close: () => void) {
  const [pending, setPending] = useState<'cancel'|'navigate'>()
  function request(intent:'cancel'|'navigate', proceed:()=>void) {
    if (action.busy) return
    if (dirty && pending !== intent) setPending(intent)
    else proceed()
  }
  const cancel = () => request('cancel',close)
  const navigate = (go:()=>void) => request('navigate',go)
  function edited() {
    setPending(undefined)
    action.clear()
  }
  const warning = !dirty || !pending ? '' : pending === 'navigate'
    ? 'Eingaben verwerfen? Zum Verwerfen den Link erneut wählen.'
    : 'Eingaben verwerfen? Zum Verwerfen erneut abbrechen.'
  return {cancel, navigate, edited, warning}
}
