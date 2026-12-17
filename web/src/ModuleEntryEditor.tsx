import { Form } from '@/components/ui/field'
import { useMemo, type FormEvent } from 'react'
import { useForm, type UseFormRegisterReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormField } from './components/form-field'
import { useFormDialog } from './components/use-form-dialog'
import { fieldName, moduleEntryForm } from './module-entry-form'
import type { ModuleEntry, ModuleField, ModuleForm, NewModuleEntry } from '../../shared/modules'
import type { Patient } from '../../shared/types'
import type { GoalInput } from './GoalHistory'
import { Actions, Avatar, ErrorBox, fullName, Modal, padDate, useAction } from './common'

interface Options { entries: ModuleEntry[], labels: Map<string, string> }

export default function EntryEditor({form, entries, labels, patient, close, save, firstGoal, goalInput}: Options & {
  form: ModuleForm, patient: Patient, close: () => void, save: (input: NewModuleEntry) => Promise<void>,
  firstGoal:boolean, goalInput?:GoalInput,
}) {
  const action = useAction()
  const {fields, schema, defaultValues} = useMemo(() => {
    const fixed = firstGoal ? {kind:'Erstziel'} : goalInput?.values ?? {}
    const fields = form.fields.filter(field => !(firstGoal && field.id === 'previous') && !Object.hasOwn(fixed,field.id))
      .map(field => goalInput && form.id === 'goal' && field.id === 'kind' && field.type === 'select'
        ? {...field, options:field.options.filter(kind=>kind!=='Erstziel')} : field)
    return {fields, ...moduleEntryForm(fields, fixed)}
  }, [form, firstGoal, goalInput])
  const {register, handleSubmit, setError, formState:{errors,isDirty}} = useForm({defaultValues, resolver:zodResolver(schema)})
  const {cancel,edited,warning} = useFormDialog(action,isDirty,close)
  const submit = handleSubmit(values => action.run(() => save({formId:form.id, values})))
  function validate(event: FormEvent<HTMLFormElement>) {
    // Incomplete numbers and dates can have an empty DOM value. Never silently
    // omit them as optional fields when using custom validation.
    for (const control of event.currentTarget.elements) {
      if (control instanceof HTMLInputElement && control.validity.badInput) {
        event.preventDefault()
        setError(control.name,{message:'Bitte die Eingabe vervollständigen.'},{shouldFocus:true})
        return
      }
    }
    void submit(event)
  }
  const current=goalInput?.context
  return <Modal title={firstGoal?'Erstziel':form.name} onClose={cancel}>
    <Form layout="grid" autoComplete="off" inert={action.busy} noValidate onChange={edited} onSubmit={validate}>
      <div className="wide name"><Avatar name={fullName(patient)}/>{fullName(patient)} · {padDate(patient.birthDate)}</div>
      {current && <div className="wide goal-context">
        <strong>{form.id==='goal'?'Bisheriges Ziel':'Ziel'} · {labels.get(current.goal.id)}</strong>
        <span>Kriterium · {current.goal.values.criterion}</span>
        {current.latestSession && <span>Maßnahme · {labels.get(current.latestSession.id)}</span>}
        {current.latestEvaluation && <span>Zielabgleich · {labels.get(current.latestEvaluation.id)}</span>}
      </div>}
      {fields.map((field, index) => <Field key={field.id} field={field}
        registration={register(fieldName(field))} error={errors[fieldName(field)]?.message}
        focus={index === 0} entries={entries} labels={labels}/>)}
      <small className="wide">Gespeicherte Einträge bleiben unverändert. Ergänzungen können als neuer Eintrag erfasst werden.</small>
      <ErrorBox message={warning}/>
      <Actions action={action} onClose={cancel} label="Eintrag speichern"/>
    </Form>
  </Modal>
}

function Field({field, focus, entries, labels, registration, error}: Options & {
  field: ModuleField, focus: boolean, registration: UseFormRegisterReturn, error?: string,
}) {
  const props = { ...registration, label:field.label + (field.required ? '' : ' (optional)'),
    error, required:field.required, 'data-focus':focus || undefined }
  switch (field.type) {
    case 'text': return <FormField {...props} wide maxLength={500}/>
    case 'textarea': return <FormField {...props} wide as="textarea" rows={3} maxLength={10000}/>
    case 'date': return <FormField {...props} type="date" min="0001-01-01" max="9999-12-31"/>
    case 'number': return <FormField {...props} type="number" step={1} min={field.min} max={field.max}/>
    case 'select':
    case 'reference':
      return <FormField {...props} as="select" wide>
        <option value="">{field.required ? 'Bitte auswählen' : 'Keine Angabe'}</option>
        {field.type === 'select'
          ? field.options.map(option => <option key={option}>{option}</option>)
          : entries.filter(e => e.formId === field.formId).map(e => <option key={e.id} value={e.id}>{labels.get(e.id)}</option>)}
      </FormField>
  }
}
