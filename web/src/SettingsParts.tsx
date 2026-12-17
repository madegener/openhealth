import { Button } from '@/components/ui/button'
import { FormActions } from '@/components/ui/field'
import { SearchInput } from '@/components/ui/search-input'
import { Spinner } from '@/components/ui/spinner'
import type { ReactNode } from 'react'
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
    <FormActions>
      <span className="grow"/>
      <Button variant="outline" data-focus onPress={cancel} isDisabled={action.busy}>Abbrechen</Button>
      <Button variant="outline" className="danger" onPress={() => action.run(confirm)} isDisabled={action.busy}>
        {action.busy && <Spinner/>}{label}
      </Button>
    </FormActions>
  </Modal>
}

export function SettingsSearch({label, value, change}: {label: string, value: string, change: (text: string) => void}) {
  return <SearchInput aria-label={label} placeholder={label} value={value}
    autoComplete="off" onChange={event => change(event.currentTarget.value)}/>
}
