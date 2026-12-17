// SPDX-License-Identifier: AGPL-3.0-only
import proofs from '../docs/examples/country-approval.json' with {type:'json'}
import de0 from '../docs/examples/country/de-1.0.0.json' with {type:'json'}
import de1 from '../docs/examples/country/de-1.1.0.json' with {type:'json'}
import de2 from '../docs/examples/country/de-1.1.1.json' with {type:'json'}
import xz0 from '../docs/examples/country/xz-1.0.0.json' with {type:'json'}
import xz1 from '../docs/examples/country/xz-1.1.0.json' with {type:'json'}
import xz2 from '../docs/examples/country/xz-1.1.1.json' with {type:'json'}
import {verifyRelease,type Country,type VerifiedRelease} from '../shared/country-release.js'

export const roots=proofs.roots
const files={DE:[de0,de1,de2],XZ:[xz0,xz1,xz2]}
export async function releases(country:Country){
  const chain:VerifiedRelease[]=[]
  for(const profile of files[country]){
    const id=(country.toLowerCase()+'-'+profile.version) as keyof typeof proofs.releases
    const input={...proofs.releases[id],profile}
    chain.push(await verifyRelease(input,roots[country],country,chain.at(-1)))
  }
  return chain
}
export async function catalogue(){
  const [DE,XZ]=await Promise.all([releases('DE'),releases('XZ')])
  return {DE,XZ}
}
