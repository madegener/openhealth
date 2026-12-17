// SPDX-License-Identifier: AGPL-3.0-only
import {z} from 'zod'

// This directory cannot be expanded by a client or by an imported envelope.
export const addresses={
  nord:'nord@kim.test.invalid', sued:'sued@kim.test.invalid', west:'west@kim.test.invalid',
}
export const mailbox=z.enum(['nord','sued','west'])
export type Mailbox=z.infer<typeof mailbox>
export const offices:Record<Mailbox,string>={nord:'Nord',sued:'Süd',west:'West'}
const reportId=z.union([z.literal('example'),z.uuid()])
export const draft=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('letter'),from:mailbox,to:mailbox,patientId:z.uuid(),
    report:reportId,attachment:z.union([reportId,z.literal('sample-sheet')]).nullable()}),
  z.strictObject({kind:z.literal('reply'),inbox:z.uuid(),text:z.string().trim().min(1).max(2000)}),
])
export type KimDraft=z.infer<typeof draft>
export type KimReport={id:string,title:string,text:string}

const text=z.string().trim().min(1).max(12000)
export const digest=z.string().regex(/^[a-f0-9]{64}$/)
export const letter=z.strictObject({
  id:z.uuid(),from:mailbox,to:mailbox,
  person:z.strictObject({firstName:text.max(100),lastName:text.max(100),birthDate:z.iso.date()}),
  subject:z.literal('eArztbrief · Testfall'),body:text,
  attachment:z.strictObject({name:z.literal('Anlage.txt'),text}).nullable(),
  parent:z.strictObject({id:z.uuid(),digest}).nullable(),
}).refine(l=>l.from!==l.to && !(l.parent && (l.attachment || l.parent.id===l.id)))
export type KimLetter=z.infer<typeof letter>
export type KimPreview={letter:KimLetter,token:string}
export type KimTransfer={file?:string,duplicate?:boolean,conflict?:boolean}
export type KimItem={
  id:string,letter:KimLetter,direction:'in'|'out',created:string,patientId?:string,
  entryId?:string,sent?:string,receipt?:string,conflict?:string,blocked?:string,
}
export type KimBox={paired:boolean,boxes:Mailbox[],items:KimItem[]}
