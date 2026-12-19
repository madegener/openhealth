import {z} from 'zod'

export const profile='BMP-2.8-M/1'

const text=z.string().min(1).max(12).regex(/^[\x20-\x7eÄÖÜäöüß]+$/).refine(s=>s.trim()===s)
const amount=z.int().min(1).max(99).optional()
const schedule=z.strictObject({
  morning:amount, noon:amount, evening:amount, night:amount, unit:text,
}).refine(s=>s.morning || s.noon || s.evening || s.night,'Mindestens eine Tageszeit angeben.')

/** A single PZN-based medication entry. Does not look up or assess a product. */
export const medicationSchema=z.strictObject({
  pzn:z.string().regex(/^\d{8}$/).refine(p=>p!=='00000000'),
  dosage:z.union([schedule,z.strictObject({text})]),
})
export type Medication=z.infer<typeof medicationSchema>

function attribute(key:string,value:string|number|undefined) {
  if(value===undefined) return ''
  const escaped=String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;')
  return ' '+key+'="'+escaped+'"'
}

/** Serialize an M fragment for insertion into a section, without MP or S envelope. */
export function encodeMedication(input:Medication) {
  const {pzn,dosage}=medicationSchema.parse(input)
  const dose='text' in dosage ? attribute('t',dosage.text) :
    attribute('m',dosage.morning)+attribute('d',dosage.noon)+attribute('v',dosage.evening)+
    attribute('h',dosage.night)+attribute('dud',dosage.unit)
  return '<M'+attribute('p',Number(pzn))+dose+'/>'
}
