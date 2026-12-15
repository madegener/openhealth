import {z} from 'zod'
import {calendarDate} from './dates.js'

const name=z.string().min(1).max(100).regex(/^[^\p{Cc}\p{Cf}]+$/u).refine(v=>v.trim()===v)
const code=z.string().regex(/^[A-Z0-9][A-Z0-9-]{0,39}$/)
export const sampleMeasurement={
  format:'openhealth-measurement/1',synthetic:true,model:'OH-Sim-1',adapter:'1.0.0',serial:'LAB-01',
  reference:'PROBE-17',version:1,person:{firstName:'Maja',lastName:'Testfall',birthDate:'1996-06-05'},
  date:'2026-01-02',count:12,
} as const
export const measurement=z.strictObject({
  format:z.literal(sampleMeasurement.format),synthetic:z.literal(true),model:z.literal(sampleMeasurement.model),
  adapter:z.literal(sampleMeasurement.adapter),serial:code,reference:code,version:z.int().min(1).max(100),
  person:z.strictObject({firstName:name,lastName:name,birthDate:z.iso.date().min(10)}),
  date:z.iso.date(),count:z.int().min(0).max(10000),
}).refine(m=>m.person.birthDate>='0001-01-01' && m.person.birthDate<=m.date && m.date<=calendarDate())
export type Measurement=z.infer<typeof measurement>
export type DeviceResult={id:string,data:Measurement,match:'missing'|'multiple'|'changed'|'unique',
  patientId?:string,entryId?:string,approved?:number,previous?:number}
