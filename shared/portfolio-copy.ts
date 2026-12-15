// SPDX-License-Identifier: AGPL-3.0-only
import {issuedSchema,signedSchema,type Issued,type SignedCopy} from './portfolio-format.js'
export type Verified={item:Issued,fingerprint:string,signed:SignedCopy}
export function demand(ok:unknown,message:string):asserts ok {if(!ok) throw new Error(message)}
export function parseFile(raw:string):unknown {
  // A JSON parser would discard earlier occurrences of the same (possibly escaped) key.
  try {
    const value:unknown=JSON.parse(raw)
    const keys:Set<string>[]=[]
    // Scan the already validated strings in linear space. A regexp with a
    // repeated alternative exhausts V8's backtracking stack on large maps.
    for(let i=0;i<raw.length;i++) {
      if(raw[i]==='{') keys.push(new Set())
      else if(raw[i]==='}') keys.pop()
      else if(raw[i]==='"') {
        const start=i
        while(++i<raw.length && raw[i]!=='"') if(raw[i]==='\\') i++
        let next=i+1
        while(next<raw.length && /\s/.test(raw[next])) next++
        if(raw[next]!==':') continue
        const name=JSON.parse(raw.slice(start,i+1))
        if(keys.at(-1)!.has(name)) throw new Error()
        keys.at(-1)!.add(name)
      }
    }
    return value
  } catch {throw new Error('Ungültige JSON-Datei oder doppelte Felder.')}
}
export function encoded(bytes:Uint8Array) {
  let binary=''
  for(let offset=0;offset<bytes.length;offset+=8192) binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192))
  return btoa(binary)
}
export function decoded(text:string) {
  const raw=atob(text)
  const block=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++) block[i]=raw.charCodeAt(i)
  demand(encoded(block)===text,'Unbekannte Dateikodierung.')
  return block
}
export function hex(bytes:Uint8Array){return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}
export async function verifyCopy(input:unknown):Promise<Verified> {
  const parsed=signedSchema.safeParse(input)
  demand(parsed.success,'Eine einzelne signierte Praxiskopie auswählen.')
  const signed=parsed.data
  const spki=decoded(signed.key),data=decoded(signed.data)
  const algorithm='RSASSA-PKCS1-v1_5'
  try {
    const key=await crypto.subtle.importKey('spki',spki,{name:algorithm,hash:'SHA-256'},true,['verify'])
    const bits=(key.algorithm as RsaHashedKeyAlgorithm).modulusLength
    demand(bits>=2048 && bits<=4096 && encoded(new Uint8Array(await crypto.subtle.exportKey('spki',key)))===signed.key &&
      await crypto.subtle.verify(algorithm,key,decoded(signed.signature),data),'Ungültige Signatur.')
  } catch {throw new Error('Herkunftsprüfung fehlgeschlagen. Schlüssel oder Inhalt verändert.')}
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(data)
  const parsedItem=issuedSchema.safeParse(parseFile(raw))
  demand(parsedItem.success,'Inhalt, Pflichtangaben oder Korrekturbezug ungültig.')
  const fingerprint=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',spki)))
  return {item:parsedItem.data,fingerprint,signed}
}

