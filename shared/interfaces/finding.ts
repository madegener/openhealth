import {z} from 'zod'
import {calendarDate} from '../dates.js'

export type Finding = {
  firstName:string, lastName:string, birthDate:string, external:string,
  reference:string, date:string, label:string, value:string,
}

export const printable=(max:number)=>z.string().min(1).max(max).regex(/^[^\p{Cc}\p{Cf}]+$/u).refine(v=>v.trim()===v)
export const small=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,31}$/)
export const external=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,59}$/)
export const day=z.iso.date().refine(d=>d>='0001-01-01' && d<=calendarDate())
export const payload=z.string().min(1).max(32768)

export function requireMatch(ok:unknown):asserts ok {
  if(!ok) throw new Error('Das Beispiel entspricht keinem unterstützten Teilprofil.')
}

export function date8(input:string,reverse=false) {
  requireMatch(/^\d{8}$/.test(input))
  return day.parse(reverse ? input.slice(4)+'-'+input.slice(2,4)+'-'+input.slice(0,2)
    : input.slice(0,4)+'-'+input.slice(4,6)+'-'+input.slice(6))
}

export function finding(result:Finding) {
  requireMatch(result.date>=result.birthDate)
  return result
}
