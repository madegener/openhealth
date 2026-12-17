import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Form, Label } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {useState} from 'react'
import {ChevronRight} from 'lucide-react'
import {calendarDate} from '../../shared/dates'
import {registerDecisions, registerItems, registerLimits, registerStatus,
  type RegisterEntry, type RegisterItem} from '../../shared/pilot-register'
import {Actions, Modal, padDate, useAction} from './common'
import './pilot-register.css'

type Props = {
  entries:RegisterEntry[]
  readonly:boolean
  today?:string
  onSave:(value:RegisterEntry)=>Promise<void>
}
type Selection = {item:RegisterItem, entry?:RegisterEntry, save:Props['onSave']}
const headings={review:'Prüfregister Deutschland',start:'Nachweise für den Start'}

export function PilotRegister({entries,readonly,onSave,today=calendarDate()}:Props) {
  // Keep the callback and its plan revision paired with the values shown when the editor opened.
  const [selected,select]=useState<Selection>()
  return <div className="pilot-flow">
    {(['review','start'] as const).map(group=>{
      const items=registerItems.filter(item=>item.group===group).map(item=>{
        const entry=entries.find(e=>e.id===item.id)
        return {item,entry,reason:registerStatus(item,entry,today)}
      })
      return <Card as="section" variant="pilot" key={group}>
        <div className="pilot-top">
          <h3>{headings[group]}</h3>
          <span className="pilot-caption">{items.filter(i=>!i.reason).length} von {items.length} geklärt</span>
        </div>
        <p className="pr-guide">{group==='review'?
          'Für jedes Thema die Anwendung im geplanten Umfang prüfen. Auch eine Ausnahme braucht eine Begründung und einen Beleg.':
          'Alle vier Nachweise sind erforderlich. Die Angaben dienen ausschließlich der Simulation.'}</p>
        {items.map(({item,entry,reason})=>
          <Button variant="plain" key={item.id} className="pr-item" aria-label={item.title} aria-describedby={'pr-'+item.id}
            onPress={()=>select({item,entry,save:onSave})}>
            <span>{item.title}
              {entry && <small>{entry.owner} · {padDate(entry.date)}
                {entry.reviewBy && ' · gültig bis '+padDate(entry.reviewBy)}</small>}
            </span>
            <span id={'pr-'+item.id} className={'pilot-pill '+(!entry?'gray':reason?'pr-attention':entry.decision==='exception'?'':'green')}>
              {reason ?? (entry && registerDecisions[entry.decision])}
            </span>
            <ChevronRight size={16} aria-hidden="true"/>
          </Button>)}
      </Card>
    })}
    {selected && <RegisterDialog selected={selected} today={today} readonly={readonly} close={()=>select(undefined)}/>}
  </div>
}

function RegisterDialog({selected,today,readonly,close}:{
  selected:Selection, today:string, readonly:boolean, close:()=>void
}) {
  const {item,entry,save}=selected
  const action=useAction()
  const [decision,choose]=useState<RegisterEntry['decision']>(entry?.decision ?? 'open')
  const finish=()=>{if (!action.busy) close()}
  function field(key:keyof typeof registerLimits) {
    return {name:key,defaultValue:entry?.[key],required:true,maxLength:registerLimits[key],readOnly:readonly}
  }
  return <Modal title={item.title} className="pilot-modal pr-modal" onClose={finish}>
    <p>{item.guide}</p>
    {readonly && !entry ? <p className="pr-guide">Für dieses Thema ist kein Nachweis hinterlegt.</p> :
      <Form autoComplete="off" onSubmit={action.submit(async form=>{
        if (readonly) return
        const get=(name:keyof RegisterEntry)=>String(form.get(name) ?? '').trim()
        await save({id:item.id,decision,feature:get('feature'),purpose:get('purpose'),source:get('source'),version:get('version'),
          basis:get('basis'),owner:get('owner'),reviewer:get('reviewer'),evidence:get('evidence'),date:get('date'),
          next:get('next'),reviewBy:get('reviewBy')})
        close()
      })}>
        <div className="pilot-form-section">
          <Label>Funktion<Input data-focus {...field('feature')}/></Label>
          <Label>Zweck<Input {...field('purpose')}/></Label>
          <Label>Quelle<Input {...field('source')}/></Label>
          <Label>Fassung der Quelle<Input {...field('version')}/></Label>
          <Label>Ergebnis<NativeSelect name="decision" disabled={readonly} value={decision}
            onChange={e=>choose(e.target.value as RegisterEntry['decision'])}>
            {Object.entries(registerDecisions).map(([key,title])=>
              (key!=='exception' || item.group==='review') && <option key={key} value={key}>{title}</option>)}
          </NativeSelect></Label>
          <Label>Prüfdatum<Input type="date" name="date" max={today} required readOnly={readonly} defaultValue={entry?.date}/></Label>
          <Label className="wide">{decision==='exception'?'Begründung der Ausnahme':'Geltungsgrund'}
            <Textarea rows={2} {...field('basis')}/>
          </Label>
          <Label>Verantwortliche Person<Input {...field('owner')}/></Label>
          <Label>Prüfperson<Input {...field('reviewer')}/></Label>
          <Label className="wide">Nachweis und Ergebnis der Prüfung
            <Textarea rows={2} {...field('evidence')}/>
          </Label>
          <Label>Nächster Prüfanlass<Input {...field('next')}/></Label>
          <Label>Gültig bis einschließlich (optional)<Input type="date" name="reviewBy" readOnly={readonly} defaultValue={entry?.reviewBy}/></Label>
        </div>
        {readonly ? <small>Dieser Stand kann nur eingesehen werden.</small> : <>
          <small>Nur Belegkennungen und synthetische Angaben eintragen. Keine Zugangsdaten oder Patientenangaben.</small>
          <Actions action={action} onClose={finish} label="Nachweis speichern"/>
        </>}
      </Form>}
  </Modal>
}
