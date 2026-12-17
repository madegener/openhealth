import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'
import type {Catalog,UpdateStatus} from '../../shared/hmv/model.js'
import {ApiError} from '../helpers.js'

const release=z.strictObject({from:z.iso.date(),until:z.iso.date(),hash:z.string().regex(/^[a-f0-9]{64}$/)})
const index=z.strictObject({format:z.literal(1),checkedAt:z.iso.datetime(),releases:z.array(release).min(1)})
  .refine(({releases})=>releases.every((r,i)=>r.from<=r.until&&(!i||releases[i-1].until<r.from)))
const status=z.strictObject({ok:z.boolean(),lastAttempt:z.iso.datetime()})

export function updateStatus(dir:string):UpdateStatus {
  const file=join(dir,'index.json'),attempt=join(dir,'status.json')
  let result:UpdateStatus={automatic:true,releases:[]}
  try {
    if(existsSync(file)) result={...result,...index.parse(JSON.parse(readFileSync(file,'utf8')))}
    if(existsSync(attempt)) result={...result,...status.parse(JSON.parse(readFileSync(attempt,'utf8')))}
    return result
  } catch {
    // Invalid index means no releases. A broken status file does not invalidate the index.
    return {...result,ok:false}
  }
}

export function releaseOn(dir:string,date:string,expected?:string) {
  const release=updateStatus(dir).releases.find(r=>r.from<=date&&date<=r.until)
  if(!release) throw new ApiError(422,'P2-01 · Kein vollständiger KBV- und GKV-Stand für dieses Ausstellungsdatum.')
  if(expected!==undefined&&expected!==release.hash)
    throw new ApiError(409,'Stammdaten geändert. Bitte den neuen Stand prüfen und erneut bestätigen.')
  return release
}

export function catalogOn(dir:string,date:string,expected?:string):Catalog {
  const release=releaseOn(dir,date,expected)
  try {
    const raw=readFileSync(join(dir,'catalogs',release.hash+'.json'))
    if(createHash('sha256').update(raw).digest('hex')!==release.hash) throw Error()
    const {profile,validFrom,validUntil,tariff,priceSource,versions,groups,needs,icd,carriers,blank,prices}=JSON.parse(raw.toString())
    if(validFrom!==release.from||validUntil!==release.until||!groups?.length||!needs?.length||!blank?.length||
      !carriers?.iks||!Object.keys(icd).length||!Object.keys(prices).length||!versions||!tariff) throw Error()
    return {profile,validFrom,validUntil,tariff,priceSource,versions,groups,needs,icd,carriers,blank,prices,version:release.hash}
  } catch {
    throw new ApiError(409,'Stammdaten fehlen oder sind beschädigt. Bitte die Aktualisierung prüfen.')
  }
}
