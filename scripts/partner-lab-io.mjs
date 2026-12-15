// SPDX-License-Identifier: AGPL-3.0-only
// Only synthetic, closed data shapes. No arbitrary text fields or destinations.
import {createHash} from 'node:crypto'
import {closeSync,constants,fstatSync,fsyncSync,openSync,readSync,writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {z} from 'zod'

export class Failure extends Error {}
export function check(ok,reason) {
  if(!ok) throw new Failure(reason)
}
export const person=z.string().regex(/^TEST-PERSON-\d{4}$/)
export const hash=z.string().regex(/^[a-f0-9]{64}$/)
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function options(args,names) {
  const options=Object.fromEntries(names.map(name=>[name,{type:'string'}]))
  const {tokens,values}=parseArgs({args,options,tokens:true})
  check(tokens.length===names.length && names.every(k=>values[k]),'Option fehlt oder ist doppelt.')
  return values
}

export function read(file,schema,privateFile=false) {
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try {
    const stat=fstatSync(fd)
    check(stat.isFile() && stat.size>0 && stat.size<=1024*1024,'Reguläre Labordatei bis 1 MiB erforderlich.')
    check(!privateFile || !(stat.mode&0o077),'Geheime Prüfdatei benötigt Modus 0600.')
    const raw=Buffer.alloc(stat.size+1)
    check(readSync(fd,raw)===stat.size,'Labordatei hat sich während des Lesens geändert.')
    return schema.parse(JSON.parse(raw.toString('utf8',0,stat.size)))
  } finally {closeSync(fd)}
}

export function create(path,value) {
  const fd=openSync(path,'wx',0o600)
  try {
    writeFileSync(fd,JSON.stringify(value,null,2)+'\n')
    fsyncSync(fd)
  } finally {closeSync(fd)}
}
