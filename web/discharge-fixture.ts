// SPDX-License-Identifier: AGPL-3.0-only
// The fixture is for browser, migration and hand-off tests. No appointments
// or documents are taken from the installation.
import {evidenceSteps} from '../shared/discharge-evidence.js'
import {visitTimes,type Role} from '../shared/discharge-exchange.js'
import {createNetwork,openCount,run,type Command,type Network} from '../shared/discharge.js'

export const password='Lea-Testuebersicht-9'
export function dischargeExample(){
  let net=createNetwork()
  const counts:number[]=[]
  const snap=()=>{counts.push(openCount(net.hospital!));return net}
  function step(r:Role,c:Command){net=run(net,r,c)}
  function evidence(i:number){
    const row=evidenceSteps[i]
    step(row.station,{type:'evidence',action:row.action})
  }
  step('hospital',{type:'start'})
  const start=snap()
  step('practice',{type:'question',topic:'plan',version:1})
  step('hospital',{type:'report',version:2})
  step('hospital',{type:'report',version:1})
  step('hospital',{type:'answer',topic:'plan'})
  step('practice',{type:'accept',topic:'plan'})
  step('practice',{type:'accept',topic:'lab'})
  step('careA',{type:'return',topic:'visit',reason:'Keine Kapazität'})
  const returned=snap()
  step('hospital',{type:'request',topic:'visit',target:'careB'})
  step('careB',{type:'accept',topic:'visit',at:visitTimes[0]})
  step('hospital',{type:'confirmVisit'})
  const visit=snap()
  for(let i=0;i<3;i++)evidence(i)
  const plan=snap()
  evidence(3)
  evidence(4)
  const received=net as Network
  for(let i=5;i<8;i++)evidence(i)
  const closed=snap()
  step('practice',{type:'offerShift'})
  step('practice',{type:'takeShift'})
  evidence(8)
  const corrected=snap()
  for(let i=9;i<12;i++)evidence(i)
  const complete=snap()
  return {start,returned,visit,plan,received,closed,corrected,complete,counts}
}
