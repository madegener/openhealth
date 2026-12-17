// SPDX-License-Identifier: AGPL-3.0-only
// Regenerate a NEW synthetic trust family for a separate experiment. Keys
// exist only in this process. Normal reproducible builds consume public proofs.
import {readFileSync,writeFileSync} from 'node:fs'
import {parseProfile,checkUpgrade} from '../shared/country-profile.ts'
import {payload,digest} from '../shared/country-release.ts'
import {encoded,parseFile} from '../shared/portfolio-copy.ts'

const dest=process.argv[2]
if(!dest||process.argv.length!==3)throw Error('Eine neue Zieldatei für die öffentlichen Prüfbelege angeben.')
const keyPair=()=>crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
const sign=async(pair,bytes)=>encoded(new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,bytes)))
const publicKey=async pair=>encoded(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))
const roots={},releases={}
for(const country of ['DE','XZ']){
  let pair=await keyPair(),previous=null,prior
  for(const version of ['1.0.0','1.1.0','1.1.1']){
    const id=country.toLowerCase()+'-'+version
    const p=parseProfile(parseFile(readFileSync('docs/examples/country/'+id+'.json','utf8')))
    if(prior)checkUpgrade(prior,p)
    else roots[country]={team:p.maintenance.team,key:await publicKey(pair)}
    const changing=prior&&prior.maintenance.team!==p.maintenance.team
    const next=changing?await keyPair():pair
    const key=await publicKey(next)
    const bytes=payload(p,key,previous)
    releases[id]={format:'openhealth-country-release-v1',key,previous,signature:await sign(next,bytes),
      ...(changing?{transfer:await sign(pair,payload(p,key,previous,true))}:{})}
    previous=await digest(bytes)
    pair=next
    prior=p
  }
}
writeFileSync(dest,JSON.stringify({roots,releases},null,2)+'\n',{flag:'wx'})
