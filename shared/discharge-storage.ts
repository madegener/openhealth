// SPDX-License-Identifier: AGPL-3.0-only
// Store one encrypted journal per organisation. On open, reconstruct the
// projection by applying the same checks as at the original handover.
import {z} from 'zod'
import {decoded,demand,encoded,parseFile} from './portfolio-copy.js'
import {emptyDesk,eventSchema,evolve,type Desk} from './discharge.js'
import {station,uuid} from './discharge-exchange.js'

const format='openhealth-desk-v1'
const data=z.strictObject({caseId:uuid,role:station,events:z.array(eventSchema).max(500)})
const box=z.strictObject({format:z.literal(format),synthetic:z.literal(true),
  salt:z.base64().length(24),iv:z.base64().length(16),data:z.base64().min(24).max(2000000)})
const utf=new TextEncoder()
const params=(salt:string,iv:string)=>({name:'AES-GCM',iv:decoded(iv),additionalData:utf.encode(format+'/synthetic/'+salt)})
async function key(pass:string,salt:string){
  const bytes=decoded(salt)
  demand(bytes.length===16&&pass.trim().length>=14&&pass.length<=256,'Das Kennwort benötigt mindestens 14 Zeichen.')
  const base=await crypto.subtle.importKey('raw',utf.encode(pass.trim()),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:bytes},base,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export function replay(input:unknown):Desk{
  const log=data.parse(input)
  return log.events.reduce(evolve,emptyDesk(log.role,log.caseId))
}
export async function sealDesk(s:Desk,pass:string){
  const log=data.parse({caseId:s.caseId,role:s.role,events:s.events})
  const salt=encoded(crypto.getRandomValues(new Uint8Array(16)))
  const iv=encoded(crypto.getRandomValues(new Uint8Array(12)))
  const plain=utf.encode(JSON.stringify(log))
  try{
    const cipher=await crypto.subtle.encrypt(params(salt,iv),await key(pass,salt),plain)
    return JSON.stringify(box.parse({format,synthetic:true,salt,iv,data:encoded(new Uint8Array(cipher))}))
  }finally{plain.fill(0)}
}
export async function openDesk(raw:string,pass:string){
  try{
    demand(raw.length<=2100000,'Datei zu groß.')
    const {salt,iv,data}=box.parse(parseFile(raw))
    demand(decoded(iv).length===12,'Datei prüfen.')
    const bytes=new Uint8Array(await crypto.subtle.decrypt(params(salt,iv),await key(pass,salt),decoded(data)))
    try{return replay(parseFile(new TextDecoder('utf-8',{fatal:true}).decode(bytes)))}
    finally{bytes.fill(0)}
  }catch{throw Error('Die Übungsdatei lässt sich nicht öffnen. Kennwort und Dateistand prüfen.')}
}
