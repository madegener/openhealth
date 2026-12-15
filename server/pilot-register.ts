import { z } from 'zod'
import { calendarDate } from '../shared/dates.js'
import { registerItems, registerLimits, type RegisterEntry } from '../shared/pilot-register.js'

const field=(key:keyof typeof registerLimits)=>z.string().trim().min(1).max(registerLimits[key]).regex(/^[^\0]*$/)

export const registerEntry=z.strictObject({
  id:z.string().refine(id=>registerItems.some(item=>item.id===id),{error:'Unbekannter Eintrag im Prüfregister.'}),
  decision:z.enum(['open','verified','exception']),
  feature:field('feature'), purpose:field('purpose'), source:field('source'), version:field('version'),
  basis:field('basis'), owner:field('owner'), reviewer:field('reviewer'), evidence:field('evidence'), next:field('next'),
  date:z.iso.date().refine(day=>day<=calendarDate(),{error:'Das Prüfdatum liegt in der Zukunft.'}),
  reviewBy:z.union([z.iso.date(),z.literal('')]).default(''),
}).refine(entry=>entry.decision!=='exception' || registerItems.some(item=>item.id===entry.id && item.group==='review'),
  {error:'Für einen Startnachweis ist keine Ausnahme möglich.'})
  .refine(entry=>!entry.reviewBy || entry.reviewBy>=entry.date,
    {error:'Die Gültigkeit darf nicht vor dem Prüfdatum enden.'}) satisfies z.ZodType<RegisterEntry>
