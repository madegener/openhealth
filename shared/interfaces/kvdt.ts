import {z} from 'zod'
import {readFields} from './fields.js'

export const profile='KVDT-6.10-ADT-0101-fields/1'
export const fragmentSchema=z.strictObject({
  patientId:z.string().regex(/^[A-Za-z0-9.-]{1,20}$/),
  days:z.array(z.strictObject({
    date:z.iso.date().min(10).refine(d=>d>='0001-01-01'),
    fees:z.array(z.string().regex(/^\d{5}$/)).min(1).max(1000),
  })).min(1).max(366),
}).refine(({days})=>days.every((day,i)=>!i || days[i-1].date<day.date),
  'Leistungstage einmalig und aufsteigend angeben.')
export type AdtFragment=z.infer<typeof fragmentSchema>

/** Project the ordered 8000/3000/5000/5001 subset, preserving repeated fee codes. */
export function parseFragment(text:string):AdtFragment {
  const [header,person,...services]=readFields(text)
  if(header.code!=='8000' || header.value!=='0101' || person?.code!=='3000')
    throw new Error('ADT-Ausschnitt 0101 mit Patientennummer erwartet.')
  const days:AdtFragment['days']=[]
  for(const {code,value} of services) {
    const current=days.at(-1)
    if(code==='5000' && /^\d{8}$/.test(value)) {
      days.push({date:value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6),fees:[]})
    } else if(code==='5001' && current) current.fees.push(value)
    else throw new Error('Unerwartetes Feld oder fehlender Leistungstag.')
  }
  return fragmentSchema.parse({patientId:person.value,days})
}

function field(code:string,value:string) {
  return String(value.length+9).padStart(3,'0')+code+value+'\r\n'
}

export function encodeFragment(input:AdtFragment) {
  const {patientId,days}=fragmentSchema.parse(input)
  const text=field('8000','0101')+field('3000',patientId)+days.map(({date,fees})=>
    field('5000',date.replaceAll('-',''))+fees.map(fee=>field('5001',fee)).join('')).join('')
  if(text.length>32768) throw new Error('ADT-Ausschnitt zu groß.')
  return text
}
