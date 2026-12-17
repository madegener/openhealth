import { z } from 'zod'
import type { ModuleField } from './modules.js'

// Only the browser converts input strings to numbers. API callers must send integers.
export function moduleFieldSchema(field: ModuleField) {
  switch (field.type) {
    case 'text': return z.string().trim().min(1).max(500).regex(/^[^\0]+$/)
    case 'textarea': return z.string().trim().min(1).max(10000).regex(/^[^\0]+$/)
    case 'number': return z.int().min(field.min ?? Number.MIN_SAFE_INTEGER).max(field.max ?? Number.MAX_SAFE_INTEGER)
    case 'date': return z.iso.date()
    case 'select': return z.enum(field.options)
    case 'reference': return z.uuid().toLowerCase()
  }
}
