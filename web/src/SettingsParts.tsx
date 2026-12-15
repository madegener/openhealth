import type { ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { ErrorBox, Modal, useAction } from './common'

export type Saved = (message: string) => void

export function SettingsTitle({title, subtitle, children}: {title: string, subtitle: string, children?: ReactNode}) {
  return <div className="settings-title">
    <div><h2>{title}</h2><p>{subtitle}</p></div>
    {children}
  </div>
}

export function ConfirmChange({title, children, label, close, confirm}: {
  title: string, children: ReactNode, label: string, close: () => void, confirm: () => Promise<void>,
}) {
  const action = useAction()
  const cancel = () => { if (!action.busy) close() }
  return <Modal title={title} onClose={cancel} className="settings-dialog">
    <div className="settings-confirm">
      <p>{children}</p>
      <ErrorBox message={action.error}/>
    </div>
    <footer className="actions">
      <span className="grow"/>
      <button className="btn" data-focus onClick={cancel} disabled={action.busy}>Abbrechen</button>
      <button className="btn danger" onClick={() => action.run(confirm)} disabled={action.busy}>
        {action.busy && <LoaderCircle className="spin"/>}{label}
      </button>
    </footer>
  </Modal>
}

export function SettingsSearch({label, value, change}: {label: string, value: string, change: (text: string) => void}) {
  return <input type="search" aria-label={label} placeholder={label} value={value}
    autoComplete="off" onChange={event => change(event.currentTarget.value)}/>
}
