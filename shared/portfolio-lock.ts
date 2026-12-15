// SPDX-License-Identifier: AGPL-3.0-only
import {z} from 'zod'
import {decoded,demand,deserialize,encoded,hex,parseFile,serialize,type Folder} from './portfolio.js'
const format='openhealth-folder-v1'
const binary=(length:number)=>z.base64().length(length)
const wrapper=z.strictObject({iv:binary(16),data:binary(64)})
const envelope=z.strictObject({
  format:z.literal(format),salt:binary(24),password:wrapper,recovery:wrapper,
  iv:binary(16),data:z.base64().max(40*1024*1024),
})
const utf=new TextEncoder()
const secret=(raw:Uint8Array<ArrayBuffer>)=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
const random=(size:number)=>crypto.getRandomValues(new Uint8Array(size))
async function derive(pass:string,salt:string) {
  const key=await crypto.subtle.importKey('raw',utf.encode(pass),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:decoded(salt),iterations:600000},
    key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function params(iv:string,aad:string) {
  return {name:'AES-GCM',iv:decoded(iv),additionalData:utf.encode(format+'/'+aad)}
}
async function protect(key:CryptoKey,clear:Uint8Array<ArrayBuffer>,aad:string) {
  const iv=encoded(random(12))
  return {iv,data:encoded(new Uint8Array(await crypto.subtle.encrypt(params(iv,aad),key,clear)))}
}
async function reveal(key:CryptoKey,block:{iv:string,data:string},aad:string) {
  return new Uint8Array(await crypto.subtle.decrypt(params(block.iv,aad),key,decoded(block.data)))
}
export async function createLock(pass:string) {
  demand(pass.trim().length>=14 && pass.length<=256,'Das Kennwort benötigt mindestens 14 Zeichen.')
  const salt=encoded(random(16)),bytes=random(32),emergency=random(32)
  try {
    const password=await protect(await derive(pass,salt),bytes,'password')
    const recovery=await protect(await secret(emergency),bytes,'recovery')
    return {lock:{key:await secret(bytes),header:{format,salt,password,recovery}},code:hex(emergency)}
  } finally {bytes.fill(0); emergency.fill(0)}
}
export type Lock=Awaited<ReturnType<typeof createLock>>['lock']
export function checkSize(folder:Folder) {
  // Enforce the combined limit before replacing the last saveable state.
  demand(utf.encode(serialize(folder)).length<=30*1024*1024,
    'Diese Änderung überschreitet die Gesamtgröße der Mappe. Sie wurde nicht übernommen.')
}
export async function seal(folder:Folder,lock:Lock) {
  const clear=utf.encode(serialize(folder))
  try {
    const block=await protect(lock.key,clear,JSON.stringify(lock.header))
    demand(block.data.length<=40*1024*1024,'Datei zu groß.')
    return JSON.stringify({...lock.header,...block})
  } finally {clear.fill(0)}
}
export async function openFolder(raw:string,pass:string,recover=false) {
  demand(raw.length<=41*1024*1024,'Datei zu groß.')
  const parsed=envelope.safeParse(parseFile(raw))
  demand(parsed.success,'Eine verschlüsselte Mappe auswählen.')
  const {format,salt,password,recovery}=parsed.data
  const header={format,salt,password,recovery}
  try {
    const code=pass.trim()
    const access=recover && /^[a-f0-9]{64}$/.test(code)
      ?await secret(Uint8Array.from(code.match(/../g)!,p=>parseInt(p,16)))
      :await derive(pass,salt)
    const rawKey=await reveal(access,recover?recovery:password,recover?'recovery':'password')
    const key=await secret(rawKey)
    rawKey.fill(0)
    const clear=await reveal(key,parsed.data,JSON.stringify(header))
    try {
      const folder=await deserialize(new TextDecoder('utf-8',{fatal:true}).decode(clear))
      return {folder,lock:{key,header}}
    } finally {clear.fill(0)}
  } catch {throw new Error('Zugang nicht möglich. Kennwort, Wiederherstellungsschlüssel und Datei prüfen.')}
}
