import {z} from 'zod'
export const handoverKinds={report:'Abschlussbericht',correction:'Berichtigung',receipt:'Empfangsbestätigung',question:'Rückfrage',answer:'Antwort'}
const line=z.string().trim().min(1).max(100).regex(/^[^\p{Cc}]+$/u)
export const delivery=z.strictObject({
  format:z.literal('openhealth-report-lab-v1'),
  id:z.uuid(),thread:z.uuid(),previous:z.uuid().nullable(),reference:z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  sender:line,recipient:line,kind:z.enum(['report','correction','receipt','question','answer']),
  person:z.strictObject({firstName:line,lastName:line,birthDate:z.iso.date()}),
  version:z.int().positive(),date:z.iso.date(),purpose:z.string().trim().min(1).max(500),
  text:z.string().trim().min(1).max(30000).regex(/^[^\0]+$/),
})
export type Delivery=z.infer<typeof delivery>
export type DeliveryRecord={direction:'out'|'in',packet:Delivery,reportId?:string,source?:string}
export type ReportOption={id:string,title:string,date:string,text:string,source:string}
export type Mailbox={practice:string,reports:ReportOption[],items:DeliveryRecord[]}
export type Envelope={format:'openhealth-transfer-v1',payload:string}
export type DeliveryPreview={packet:Delivery,token:string,duplicate:boolean}
export type DeliveryResult={duplicate:boolean,id:string,file?:Envelope,code?:string}
