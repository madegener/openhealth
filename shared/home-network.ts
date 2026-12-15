// SPDX-License-Identifier: AGPL-3.0-only
// Transport between Home, the patient portal and a single invited practice.
// The portal carries ciphertext only. The 256-bit invitation secret never goes there.
import {z} from 'zod'
import {signedSchema} from './portfolio-format.js'
import {decoded,demand,encoded,hex,parseFile,verifyCopy} from './portfolio-copy.js'

const uuid=z.uuid().refine(v=>v===v.toLowerCase())
const hexKey=z.string().regex(/^[0-9a-f]{64}$/)
const text=(max:number)=>z.string().min(1).max(max).refine(v=>v.trim()===v &&
  !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v.replace(/\r?\n/g,' ')))
const infoSchema=z.strictObject({id:uuid,practice:text(200).refine(s=>!s.includes('\n')),day:z.iso.date(),
  time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),expires:z.iso.datetime()})
export const ticketSchema=infoSchema.extend({format:z.literal('openhealth-invite-v1'),synthetic:z.literal(true),proof:hexKey})
export const letterSchema=z.strictObject({id:uuid,question:text(500),attachment:signedSchema.optional()})
export const responseSchema=z.strictObject({letterId:uuid,receivedAt:z.iso.datetime(),
  answer:z.strictObject({text:text(2000),at:z.iso.datetime(),nextStep:text(500).optional()}).optional()})
const question='openhealth-question-v1',answer='openhealth-answer-v1'
export const envelopeSchema=z.strictObject({format:z.enum([question,answer]),synthetic:z.literal(true),
  ticketId:uuid,iv:z.base64().length(16),data:z.base64().min(24).max(200000)})
export type TicketInfo=z.infer<typeof infoSchema>
export type Ticket=z.infer<typeof ticketSchema>
export type Letter=z.infer<typeof letterSchema>
export type ResponseBody=z.infer<typeof responseSchema>
export type Envelope=z.infer<typeof envelopeSchema>
// The portable, offline exercise is replayable even after the sample appointment.
export const offlineExamplePeriod={day:'2026-12-18',expires:'2099-12-31T23:00:00Z'}
export function offlineExample(t:Ticket) {
  return t.expires===offlineExamplePeriod.expires && t.day===offlineExamplePeriod.day
}
export const networkRoute='/api/v1/patient-app/network'

const utf=new TextEncoder()
function bytes(code:string){
  demand(hexKey.safeParse(code).success,'Getrennt ausgehändigten Termincode prüfen.')
  return Uint8Array.from(code.match(/../g)!,p=>parseInt(p,16))
}
async function derive(id:string,code:string,purpose:string){
  const key=await crypto.subtle.importKey('raw',bytes(code),'HKDF',false,['deriveKey'])
  const hmac=purpose==='invite'
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:utf.encode(id),info:utf.encode('openhealth-home-v1/'+purpose)},
    key,hmac?{name:'HMAC',hash:'SHA-256',length:256}:{name:'AES-GCM',length:256},
    false,hmac?['sign','verify']:['encrypt','decrypt'])
}
function ticketText(t:TicketInfo) {
  return utf.encode(JSON.stringify(['openhealth-invite-v1',true,t.id,t.practice,t.day,t.time,t.expires]))
}
export async function issueTicket(input:TicketInfo,code:string):Promise<Ticket> {
  const info=infoSchema.parse(input)
  const key=await derive(info.id,code,'invite')
  const proof=hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,ticketText(info))))
  return {...info,format:'openhealth-invite-v1',synthetic:true,proof}
}
export async function verifyTicket(input:unknown,code:string):Promise<Ticket> {
  const t=ticketSchema.safeParse(input)
  demand(t.success,'Die Einladung ist ungültig.')
  const ticket=t.data
  demand(await crypto.subtle.verify('HMAC',await derive(ticket.id,code,'invite'),bytes(ticket.proof),ticketText(ticket)),
    'Termincode und Einladung stimmen nicht überein.')
  return ticket
}
async function encrypt(ticket:Ticket,code:string,format:Envelope['format'],body:unknown):Promise<Envelope>{
  const t=await verifyTicket(ticket,code)
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:ticketText(t)},
    await derive(t.id,code,format),utf.encode(JSON.stringify(body)))
  return envelopeSchema.parse({format,synthetic:true,ticketId:t.id,iv:encoded(iv),data:encoded(new Uint8Array(encrypted))})
}
async function decrypt(ticket:Ticket,code:string,file:Envelope,format:Envelope['format']){
  const t=await verifyTicket(ticket,code),e=envelopeSchema.parse(file)
  demand(e.ticketId===t.id && e.format===format,'Datei gehört zu einem anderen Vorgang.')
  try{
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:decoded(e.iv),additionalData:ticketText(t)},
      await derive(t.id,code,format),decoded(e.data))
    return parseFile(new TextDecoder('utf-8',{fatal:true}).decode(clear))
  } catch {throw new Error('Datei beschädigt oder falscher Termin.')}
}
async function checkedLetter(input:unknown){
  const body=letterSchema.parse(input)
  if(body.attachment){
    const c=await verifyCopy(body.attachment)
    demand(!c.item.corrects,'Eine einzelne Berichtigung ist keine eigenständige Anlage.')
  }
  return body
}
export async function sealLetter(ticket:Ticket,code:string,body:Letter):Promise<Envelope>{
  return encrypt(ticket,code,question,await checkedLetter(body))
}
export async function readLetter(ticket:Ticket,code:string,file:Envelope):Promise<Letter>{
  return checkedLetter(await decrypt(ticket,code,file,question))
}
export async function sealAnswer(ticket:Ticket,code:string,body:ResponseBody):Promise<Envelope>{
  return encrypt(ticket,code,answer,responseSchema.parse(body))
}
export async function readAnswer(ticket:Ticket,code:string,file:Envelope):Promise<ResponseBody>{
  return responseSchema.parse(await decrypt(ticket,code,file,answer))
}
