import { useId, type ComponentProps } from 'react'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import './form-field.css'

type Props = { label: string, error?: string, wide?: boolean } & (
  | ({ as?: 'input' } & ComponentProps<typeof Input>)
  | ({ as: 'textarea' } & ComponentProps<typeof Textarea>)
  | ({ as: 'select' } & ComponentProps<'select'>)
)

// Forward register()'s name, ref and handlers to the actual control. Keep the
// description outside the label so a validation error never changes its name.
export function FormField({ label, error, wide, ...control }: Props) {
  const errorId = useId()
  const validation = {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
  }
  let input
  if (control.as === 'select') {
    const { as: _, ...select } = control
    input = <select {...select} {...validation}/>
  } else if (control.as === 'textarea') {
    const { as: _, ...textarea } = control
    input = <Textarea {...textarea} {...validation}/>
  } else {
    const { as: _, ...field } = control
    input = <Input {...field} {...validation}/>
  }
  return <div className={wide ? 'form-field wide' : 'form-field'}>
    <label>{label}{input}</label>
    {error && <span id={errorId} role="alert">{error}</span>}
  </div>
}
