import { Form } from '@/components/ui/field'
import { useState, type FormEventHandler, type ReactNode } from 'react'
import { feeAdvisories, type FeeInput } from '../../shared/fees'
import type { Patient } from '../../shared/types'
import { Actions, ErrorBox, fullName, Modal, padDate, useAction } from './common'
import { useFormDialog } from './components/use-form-dialog'

export { decimal, hundredths } from './invoice-form'

export function FeeAdvisories({items}:{items:FeeInput[]}) {
  const notices=feeAdvisories(items)
  return notices.length ? <ul className="bill-advisories wide" aria-label="Prüfhinweise">
    {notices.map(notice=><li key={notice}>{notice}</li>)}
  </ul> : null
}

type DialogProps = {
  title:string, label:string, patient:Patient, close:()=>void, children:ReactNode, footer?:ReactNode, large?:boolean,
}

export function BillingDialog({submit,...props}:DialogProps & {submit:(data:FormData)=>Promise<void>}) {
  const action=useAction()
  const [dirty,mark]=useState(false)
  return <BillingFormDialog {...props} action={action} dirty={dirty} onEdit={()=>mark(true)}
    onSubmit={action.submit(submit)}/>
}

export function BillingFormDialog({title,label,patient,close,children,large=false,footer,action,dirty,onEdit,onSubmit}:DialogProps & {
  action:ReturnType<typeof useAction>, dirty:boolean, onEdit?:()=>void,
  onSubmit:FormEventHandler<HTMLFormElement>,
}) {
  const {cancel,edited,warning}=useFormDialog(action,dirty,close)
  return <Modal title={title} className={'bill-dialog'+(large?' bill-large':'')} onClose={cancel}>
    <Form layout="grid" autoComplete="off" inert={action.busy} onSubmit={onSubmit}
      onChange={()=>{onEdit?.();edited()}}>
      <div className="bill-identity wide"><b>{fullName(patient)}</b> · {padDate(patient.birthDate)}</div>
      {children}
      <div className="bill-footer wide">
        <ErrorBox message={warning}/>
        <Actions action={action} label={label} onClose={cancel}>{footer}</Actions>
      </div>
    </Form>
  </Modal>
}
