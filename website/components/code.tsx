'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export default function Code({ children, name = 'Terminal' }: { children: string; name?: string }) {
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(children)
      setStatus('Kopiert')
    } catch {
      setStatus('Bitte manuell kopieren')
    }
    window.setTimeout(() => setStatus(''), 2600)
  }
  return (
    <div className="code">
      <div className="flex items-center justify-between gap-2">
        <span>{name}</span>
        <button onClick={copy} className="inline-flex items-center gap-2" aria-live="polite">
          {status === 'Kopiert' ? <Check size={16} /> : <Copy size={16} />} {status || 'Kopieren'}
        </button>
      </div>
      <pre><code>{children}</code></pre>
    </div>
  )
}
