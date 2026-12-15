import { useState, type ReactNode } from 'react'
import { feeAdvisories, type FeeInput } from '../../shared/fees'
import type { Patient } from '../../shared/types'
import { Actions, fullName, Modal, padDate, useAction } from './common'

export const decimal = (n:number)=>(n/100).toFixed(2).replace('.',',')

// German input, no float rounding, exponent or ambiguous thousands separator.
export function hundredths(value:string) {
  const match=/^(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!match) throw new Error('Zahlen mit höchstens zwei Nachkommastellen ohne Tausendertrennzeichen eingeben.')
  return Number(match[1])*100+Number((match[2] ?? '').padEnd(2,'0'))
}

export function FeeAdvisories({items}:{items:FeeInput[]}) {
  const notices=feeAdvisories(items)
  return notices.length ? <ul className="bill-advisories wide" aria-label="Prüfhinweise">
    {notices.map(notice=><li key={notice}>{notice}</li>)}
  </ul> : null
}

export function BillingDialog({title,label,patient,close,submit,children,large=false,footer,edited=false}:{
  title:string, label:string, patient:Patient, close:()=>void, submit:(data:FormData)=>Promise<void>,
  children:ReactNode, large?:boolean, footer?:ReactNode, edited?:boolean,
}) {
  const action=useAction()
  const [dirty,mark]=useState(false)
  const [discard,ask]=useState(false)
  function cancel() {
    if (action.busy) return
    if ((dirty || edited) && !discard) return ask(true)
    close()
  }
  return <Modal title={title} className={'bill-dialog'+(large?' bill-large':'')} onClose={cancel}>
    <form className="form-grid" autoComplete="off" inert={action.busy} onSubmit={action.submit(submit)}
      onChange={()=>{mark(true);ask(false);action.clear()}}>
      <div className="bill-identity wide"><b>{fullName(patient)}</b> · {padDate(patient.birthDate)}</div>
      {children}
      <div className="bill-footer wide">
        {discard && <div role="alert" className="error">Eingaben verwerfen? Zum Verwerfen erneut abbrechen.</div>}
        <Actions action={action} label={label} onClose={cancel}>{footer}</Actions>
      </div>
    </form>
  </Modal>
}
