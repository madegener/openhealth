import {can} from '../shared/access.js'
import type {User} from '../shared/types.js'
import {readJson,sealJson} from './data-protection.js'

// The prefix is a selector for SQL filtering, never the source of authority.
// Both the authenticated context and encrypted object bind the protection level.
// Old standard sources continue to use their original context and body.
export const privateTag=Buffer.from('OH/Doc/Private/1','ascii')
export const privateContext=(context:string)=>'private/v1/'+context
export const isPrivate=(source:Buffer)=>source.subarray(0,privateTag.length).equals(privateTag)
export const generalDocument=`substring(protected_source from 1 for ${privateTag.length}) <> decode('${privateTag.toString('hex')}','hex')`
export const readPrivate=(user:User)=>can(user,'core.documents.confidential.read')
export const writePrivate=(user:User)=>readPrivate(user) && can(user,'core.documents.confidential.write')
export const eventFor=(scope:'confidential'|undefined,action:string)=>(scope?'confidential.':'document.')+action

export type DocumentSource=string|{scope:'confidential',value:string}

export function sourceValue(value:string,scope?:'confidential'):DocumentSource {
  return scope?{scope,value}:value
}

export function sealSource(context:string,value:string,scope?:'confidential') {
  if(!scope) return sealJson(context,value)
  return Buffer.concat([privateTag,sealJson(privateContext(context),sourceValue(value,scope))])
}

export function openSource(context:string,bytes:Buffer):DocumentSource {
  if(!isPrivate(bytes)) {
    const source=readJson<string>(context,bytes)
    if(typeof source!=='string') throw Error('Ungültiger Dokumentbereich.')
    return source
  }
  const source=readJson<DocumentSource>(privateContext(context),bytes.subarray(privateTag.length))
  if(typeof source!=='object' || source?.scope!=='confidential' || typeof source.value!=='string') {
    throw Error('Ungültiger Dokumentbereich.')
  }
  return source
}
