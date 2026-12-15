// SPDX-License-Identifier: AGPL-3.0-only
// Transport between the issuer, personal offline reader and the receiving practice.
export type Subject={ name:string, birthDate:string }
export type Issued={
  format:'openhealth-copy-v1', synthetic:true,
  id:string, series:string, version:number, kind:'appointment'|'report'|'plan'|'correction',
  subject:Subject, source:string, author:string, title:string, createdAt:string,
  eventDate:string|null, body:string, reason?:string, corrects?:string
}
// Standard padded base64. Signature over decoded data bytes (UTF-8 JSON of Issued).
// RSA PKCS#1 v1.5 SHA-256, SPKI DER public key, at least 2048 bits.
export type SignedCopy={key:string,data:string,signature:string}
export type Delivery={
  format:'openhealth-delivery-v1',synthetic:true,id:string,recipient:string,
  channel:'file'|'paper',documents:SignedCopy[]
}
export type Receipt={
  format:'openhealth-receipt-v1',synthetic:true,deliveryId:string,recipient:string,
  channel:'file'|'paper',revision:number,issuedAt:string,
  documents:{id:string,status:'pending'|'accepted',note:string}[]
}

import {z} from 'zod'
const text=(max:number)=>z.string().min(1).max(max).refine(t=>!!t.trim() && !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(t))
const line=text(200)
const uuid=z.uuid().refine(v=>v===v.toLowerCase())
export const issuedSchema=z.strictObject({
  format:z.literal('openhealth-copy-v1'),synthetic:z.literal(true),id:uuid,series:uuid,
  version:z.int().min(1).max(99999),kind:z.enum(['appointment','report','plan','correction']),
  subject:z.strictObject({name:line,birthDate:z.iso.date()}),source:line,author:line,title:line,
  createdAt:z.iso.datetime(),eventDate:z.iso.date().nullable(),
  body:z.string().min(1).max(16000).refine(t=>!!t.trim() && text(16000).safeParse(t.replace(/\r?\n/g,' ')).success),
  reason:text(1000).optional(),corrects:uuid.optional(),
}).refine(t=>(t.kind==='correction')===Boolean(t.corrects) && t.id!==t.corrects &&
  (t.version===1 && !t.corrects || !!t.reason),'Bezug oder Änderungsgrund fehlt.')
export const signedSchema=z.strictObject({key:z.base64().max(1200),signature:z.base64().max(800),data:z.base64().max(135000)})
const header={synthetic:z.literal(true),recipient:line,channel:z.enum(['file','paper'])}
export const deliverySchema=z.strictObject({format:z.literal('openhealth-delivery-v1'),...header,id:uuid,
  documents:z.array(signedSchema).min(1).max(30)})
export const receiptSchema=z.strictObject({format:z.literal('openhealth-receipt-v1'),...header,
  deliveryId:uuid,revision:z.int().positive(),issuedAt:z.iso.datetime(),
  documents:z.array(z.strictObject({id:uuid,status:z.enum(['pending','accepted']),
    note:z.union([z.literal(''),text(500)])})).min(1).max(30)})
