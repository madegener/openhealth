// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import type {TestContext} from 'node:test'
import {calendarDate,plusDays} from '../shared/dates.js'
import {networkRoute,type Ticket} from '../shared/home-network.js'
import type {NetworkView} from '../shared/home-network-staff.js'
import {exerciseFixture} from './exercises-fixture.js'

export const question='Wie kann ich meine Übungen besser in den Arbeitstag integrieren?'
export const answer={text:'Wir besprechen Ihre Arbeitszeiten.',nextStep:'Gemeinsam die Pausen im Kalender ansehen.'}
export const note='Tagesablauf im Gespräch erfragt.'
export async function networkPractice(t:TestContext,name:string) {
  const fix=await exerciseFixture(t)
  const {call,person,patient,url}=fix
  const {user}=await call('/me')
  await call('/practice',{...await call('/practice'),name},200,'PUT')
  const slot=await call('/appointments',{date:plusDays(calendarDate(),1),start:'11:00',end:'11:30',
    type:'Behandlung',patientId:person.id,userId:user.id,room:'West',notes:'Interne Termindetails'},201)
  const path=patient+'/network'
  const list=():Promise<NetworkView>=>call(path)
  const create={action:'invite',id:slot.id,revision:slot.revision,patientRevision:person.revision,practice:name,confirmed:true}
  const invite=():Promise<{ticket:Ticket,code:string}>=>call(path,create)
  async function portal(body:object,status=200,headers:Record<string,string>={}) {
    const response=await fetch(new URL(url).origin+networkRoute,{method:'POST',
      headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
    assert.equal(response.headers.get('cache-control'),'no-store')
    assert.equal(response.status,status)
    return response.json()
  }
  return {...fix,name,user,slot,network:path,list,create,invite,send:portal}
}
