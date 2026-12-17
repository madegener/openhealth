// SPDX-License-Identifier: AGPL-3.0-only
// This module runs in the standalone reader as well as in the interoperability tests.
import {z} from 'zod'
import {deliverySchema,receiptSchema,signedSchema,
  type Issued,type Delivery,type Receipt} from './portfolio-format.js'

import {demand,parseFile,verifyCopy,type Verified} from './portfolio-copy.js'
export * from './portfolio-copy.js'
import {diarySchema,emptyDiary,validateDiary,type DiaryState} from './home-diary.js'
import {conversationSchema,emptyConversation,validateConversation,type ConversationState} from './home-conversation.js'
import {emptyHousehold,householdSchema,validateHousehold,type Household} from './household.js'
import {emptyRides,ridesSchema,type RideState} from './household-rides.js'
const memo=z.strictObject({id:z.uuid(),doc:z.uuid(),start:z.int().nonnegative(),quote:z.string().min(1).max(500),
  kind:z.enum(['Frage','Hinweis','Bitte um Prüfung']),text:z.string().trim().min(1).max(1000)})
const record=z.strictObject({id:z.uuid(),channel:z.enum(['paper','file']),recipient:z.string().min(1).max(200),
  createdAt:z.iso.datetime(),ids:z.array(z.uuid()).min(1).max(30),receipt:receiptSchema.optional()})
const legacy=z.strictObject({format:z.literal('openhealth-personal-v1'),copies:z.array(signedSchema).max(150),
  notes:z.array(memo).max(500),history:z.array(record).max(500)})
const personal=legacy.extend({format:z.literal('openhealth-personal-v2'),diary:diarySchema,conversation:conversationSchema})
const saved=personal.extend({format:z.literal('openhealth-personal-v3'),household:householdSchema,rides:ridesSchema})
export type Note=z.infer<typeof memo>
export type Sent=z.infer<typeof record>
export type Folder={copies:Verified[],notes:Note[],history:Sent[],diary:DiaryState,conversation:ConversationState,household:Household,rides:RideState}
export function emptyFolder():Folder{return {copies:[],notes:[],history:[],diary:emptyDiary(),conversation:emptyConversation(),household:emptyHousehold(),rides:emptyRides()}}

export function addCopy(folder:Folder,copy:Verified,expected:string):Folder {
  const {item:d,fingerprint}=copy
  demand(expected.trim().toLowerCase()===fingerprint,'Fingerabdruck stimmt nicht mit der Praxis überein.')
  for(const {item:p,fingerprint:other,signed} of folder.copies){
    demand(d.subject.name===p.subject.name && d.subject.birthDate===p.subject.birthDate,'Die Angaben zur Person weichen ab.')
    if(d.id===p.id) {
      demand(signed.data===copy.signed.data && fingerprint===other,'Widersprüchliche Dokumentkennung.')
      return folder
    }
    if(d.source===p.source || d.series===p.series || fingerprint===other)
      demand(fingerprint===other && d.source===p.source,'Die Zuordnung von Quelle und Schlüssel hat sich geändert.')
    if(d.series===p.series && !p.corrects && !d.corrects)
      demand(d.kind===p.kind && d.version!==p.version,'Widersprüchliche Fassung.')
  }
  if(d.corrects) demand(folder.copies.some(({item:p})=>p.id===d.corrects && !p.corrects &&
    p.series===d.series && p.version===d.version),'Zuerst das zugehörige Original aus derselben Praxis öffnen.')
  demand(folder.copies.length<150,'Die Mappe enthält bereits 150 Unterlagen.')
  return {...folder,copies:[...folder.copies,copy]}
}

export function addNote(folder:Folder,n:Note):Folder {
  const result=memo.safeParse(n)
  const body=folder.copies.find(c=>c.item.id===n.doc)?.item.body
  demand(result.success && body?.slice(n.start,n.start+n.quote.length)===n.quote,'Die markierte Textstelle fehlt oder ist zu lang.')
  demand(folder.notes.length<500 && !folder.notes.some(p=>p.id===n.id),'Kein Platz für weitere Hinweise.')
  return {...folder,notes:[...folder.notes,result.data]}
}
export function latest(folder:Folder,d:Issued) {
  return !d.corrects && !folder.copies.some(({item:p})=>!p.corrects && p.series===d.series && p.version>d.version)
}
export function corrections(folder:Folder,id:string) {
  return folder.copies.filter(c=>c.item.corrects===id)
}
export function prior(folder:Folder,recipient:string,id:string) {
  return folder.history.some(h=>h.recipient===recipient && h.ids.includes(id))
}
// Pick only complete, immutable signed originals and their direct corrections.
// A supplement may refer back only to a document sent to this same recipient.
export function prepareDelivery(folder:Folder,recipient:string,channel:Delivery['channel'],ids:string[]) {
  const chosen=new Set(ids)
  demand(chosen.size>0 && chosen.size===ids.length,'Unterlagen einzeln auswählen.')
  for(const id of ids) {
    const copy=folder.copies.find(c=>c.item.id===id)
    demand(copy,'Unterlage nicht gefunden.')
    const {corrects}=copy.item
    if(corrects) demand(chosen.has(corrects)||prior(folder,recipient,corrects),'Zuerst das Original für diesen Empfänger auswählen.')
    else for(const c of corrections(folder,id)) chosen.add(c.item.id)
  }
  const copies=folder.copies.filter(c=>chosen.has(c.item.id))
  const parsed=deliverySchema.safeParse({format:'openhealth-delivery-v1',id:crypto.randomUUID(),
    synthetic:true,recipient,channel,documents:copies.map(c=>c.signed)})
  demand(parsed.success && recipient===recipient.trim(),'Empfänger und Umfang prüfen. Höchstens 30 Unterlagen je Ausgabe.')
  return {delivery:parsed.data,copies}
}
export function register(folder:Folder,d:Delivery):Folder {
  const docs=d.documents.map(s=>folder.copies.find(c=>c.signed.data===s.data)?.item.id??'')
  const {delivery}=prepareDelivery(folder,d.recipient,d.channel,docs)
  demand(JSON.stringify({...delivery,id:d.id})===JSON.stringify(d),'Inhalt geändert. Erneut prüfen.')
  demand(folder.history.length<500 && !folder.history.some(h=>h.id===d.id),'Ausgabe bereits erfasst oder Grenze erreicht.')
  return {...folder,history:[{id:d.id,recipient:d.recipient,channel:d.channel,
    createdAt:new Date().toISOString(),ids:docs},...folder.history]}
}
export function loadReceipt(folder:Folder,input:unknown):Folder {
  const parsed=receiptSchema.safeParse(input)
  demand(parsed.success,'Beleg ungültig. Format und Pflichtangaben prüfen.')
  const r:Receipt=parsed.data,h=folder.history.find(e=>e.id===r.deliveryId)
  demand(h && h.channel===r.channel && h.recipient===r.recipient,'Beleg und Ausgabe passen nicht zusammen.')
  demand(r.documents.length===h.ids.length && h.ids.every(id=>r.documents.some(d=>d.id===id)),
    'Der Beleg muss genau die ausgegebenen Unterlagen nennen.')
  if(h.receipt) {
    if(r.revision<h.receipt.revision) return folder
    if(r.revision===h.receipt.revision) {
      demand(JSON.stringify(r)===JSON.stringify(h.receipt),'Widersprüchliche Belege mit derselben Fassung.')
      return folder
    }
    demand(h.receipt.documents.every(p=>p.status==='pending'||r.documents.some(d=>d.id===p.id&&d.status==='accepted')),
      'Die bestätigte Übernahme darf nicht zurückgesetzt werden.')
  }
  return {...folder,history:folder.history.map(item=>item===h?{...h,receipt:r}:item)}
}
export function serialize(folder:Folder) {
  validateDiary(folder.diary,folder.copies.filter(c=>c.item.kind==='plan').map(c=>c.item.id))
  validateHousehold(folder.household,folder.rides)
  return JSON.stringify(saved.parse({...folder,format:'openhealth-personal-v3',copies:folder.copies.map(c=>c.signed)}))
}
export async function deserialize(json:string) {
  const data=z.discriminatedUnion('format',[saved,personal,legacy]).parse(parseFile(json))
  let folder=emptyFolder()
  for(const input of data.copies) {
    const copy=await verifyCopy(input)
    folder=addCopy(folder,copy,copy.fingerprint)
  }
  for(const n of data.notes) folder=addNote(folder,n)
  for(const h of data.history.slice().reverse()) {
    demand(h.ids.every(id=>folder.copies.some(c=>c.item.id===id)) && !folder.history.some(s=>s.id===h.id),
      'Ausgabeverlauf ist unvollständig.')
    folder.history.unshift({...h,receipt:undefined})
    if(h.receipt) folder=loadReceipt(folder,h.receipt)
  }
  if(data.format!=='openhealth-personal-v1') {
    validateDiary(data.diary,folder.copies.filter(c=>c.item.kind==='plan').map(c=>c.item.id))
    await validateConversation(data.conversation,folder.copies)
    folder.diary=data.diary
    folder.conversation=data.conversation
  }
  if(data.format==='openhealth-personal-v3'){
    validateHousehold(data.household,data.rides)
    folder.household=data.household
    folder.rides=data.rides
  }
  return folder
}
