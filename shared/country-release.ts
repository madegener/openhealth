// SPDX-License-Identifier: AGPL-3.0-only
// Only the two synthetic public roots are trusted. A new key requires an explicit
// handover signed by the previous key, bound to this exact successor release.
import {z} from 'zod'
import {checkUpgrade,countrySchema,type CountryProfile} from './country-profile.js'
import {canonical,requireLab} from './country-lab.js'
import {decoded,hex,parseFile} from './portfolio-copy.js'

const pub=z.base64().length(88)
const sig=z.base64().length(88)
const release=z.strictObject({format:z.literal('openhealth-country-release-v1'),profile:countrySchema,
  previous:z.string().regex(/^[0-9a-f]{64}$/).nullable(),key:pub,signature:sig,transfer:sig.optional()})
export type CountryRelease=z.infer<typeof release>
export type Country=CountryProfile['country']
export type CountryRoot={key:string,team:string}
export type VerifiedRelease={data:CountryRelease,digest:string,profile:CountryProfile,signer:string}

export function countryFile(text:string){
  requireLab(new TextEncoder().encode(text).length<=65536,'Die Übungsdatei ist zu groß.')
  return parseFile(text)
}
export function payload(p:CountryProfile,key:string,previous:string|null,transfer=false){
  return new TextEncoder().encode(canonical({action:transfer?'transfer':'release',
    format:'openhealth-country-release-v1',profile:p,key,previous}))
}
export async function digest(bytes:Uint8Array<ArrayBuffer>){
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
}
async function verify(key:string,signature:string,bytes:Uint8Array<ArrayBuffer>){
  try{
    const pubKey=await crypto.subtle.importKey('raw',decoded(key),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
    return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pubKey,decoded(signature),bytes)
  }catch{return false}
}
export async function verifyRelease(input:unknown,root:CountryRoot,country:Country,prior?:VerifiedRelease):Promise<VerifiedRelease>{
  const parsed=release.safeParse(input)
  requireLab(parsed.success,'Landespaket, Regeln und Prüffälle kontrollieren.')
  const record=parsed.data
  const {profile,key,previous,signature,transfer}=record
  requireLab(profile.country===country&&previous===(prior?.digest??null),'Anderes Profil oder falscher Vorgänger.')
  const oldKey=prior?.data.key??root.key
  const oldTeam=prior?.profile.maintenance.team??root.team
  if(prior)checkUpgrade(prior.profile,profile)
  const changed=oldTeam!==profile.maintenance.team
  if(changed){
    requireLab(prior&&key!==oldKey&&transfer&&await verify(oldKey,transfer,payload(profile,key,previous,true)),
      'Die Bestätigung des abgebenden Teams fehlt oder ist ungültig.')
  }else requireLab(!transfer&&key===oldKey,'Der Schlüssel stimmt nicht mit der zuständigen Stelle überein.')
  const bytes=payload(profile,key,previous)
  requireLab(await verify(key,signature,bytes),'Die Testsignatur der neuen Fassung ist ungültig.')
  return {data:record,profile,digest:await digest(bytes),signer:await digest(decoded(key))}
}
