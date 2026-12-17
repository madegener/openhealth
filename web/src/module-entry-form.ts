import { z } from 'zod'
import { moduleFieldSchema } from '../../shared/module-fields'
import type { ModuleField, NewModuleEntry } from '../../shared/modules'

// Keep manifest IDs separate from React Hook Form's reserved paths (e.g. root).
export const fieldName = (field: ModuleField) => 'field-' + field.id

export function moduleEntryForm(fields: ModuleField[], fixed: NewModuleEntry['values']) {
  const controls = fields.map(field => ({ field, name:fieldName(field), schema:moduleFieldSchema(field) }))
  const defaultValues: Record<string, string> = Object.fromEntries(controls.map(({name}) => [name, '']))
  const schema = z.record(z.string(), z.string()).transform((raw, ctx) => {
    const values = {...fixed}
    for (const {field, name, schema} of controls) {
      const text = raw[name]?.trim()
      if (!text && !field.required) continue
      const result = schema.safeParse(text && field.type === 'number' ? Number(text) : text)
      if (!result.success || (field.type === 'date' && text < '0001-01-01')) {
        ctx.addIssue({code:'custom', path:[name], message:!text ? 'Bitte ausfüllen.' :
          field.type === 'number' ? 'Bitte eine ganze Zahl im zulässigen Bereich eingeben.' :
          'Bitte die Eingabe prüfen.'})
      } else values[field.id] = result.data
    }
    if (!Object.keys(values).length && !ctx.issues.length) {
      ctx.addIssue({code:'custom', path:[controls[0].name], message:'Bitte mindestens ein Feld ausfüllen.'})
    }
    return values
  })
  return { schema, defaultValues }
}
