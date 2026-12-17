import {type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {testServer} from './testing.js'
import {calendarDate,plusDays} from '../shared/dates.js'
import type {PortalBoard} from '../shared/portal.js'

export const pg={skip:!process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL fehlt'}
export const path='/portal-staff'
export const route=(id:string)=>path+'/requests/'+id
export const secret=()=>randomBytes(24).toString('hex')
export const contact={firstName:'Maja',lastName:'Portalprobe',birthDate:'1999-02-02',phone:'030 5550199'}
export const other={...contact,birthDate:'2001-02-02'}
export async function fixture(t:TestContext,localOrigin=false) {
  const {url,login,pool}=await testServer(t,false,undefined,localOrigin)
  const client=(headers:Record<string,string>)=>async(route:string,body?:object,expected:number|number[]=200,method=body?'POST':'GET',key?:string)=>{
    const result=await fetch(url+route,{method,headers:{...headers,'Content-Type':'application/json',
      ...(key && {'Idempotency-Key':key})},body:JSON.stringify(body)})
    const data=result.status===204?undefined:await result.json()
    assert.ok([expected].flat().includes(result.status),method+' '+route+' '+result.status+' '+JSON.stringify(data))
    assert.equal(result.headers.get('cache-control'),'no-store')
    return data
  }
  const owner=client(await login()),web=client({})
  const {user}=await owner('/me')
  const person=await owner('/patients',contact,201)
  const second=await owner('/patients',other,201)
  const slot={userId:user.id,date:plusDays(calendarDate(),7),start:'09:00',end:'09:30',room:'Privater Raum',type:'Behandlung'}
  const identity={patientId:person.id,patientRevision:person.revision,revision:1,identityConfirmed:true}
  async function headers(role:string,coverageOnly=false) {
    const keycloakId=randomUUID()
    await owner('/users',{name:'Empfang',email:keycloakId+'@example.invalid',keycloakId,role,coverageOnly},201)
    return login(keycloakId)
  }
  const staff=async(role:string,coverageOnly=false)=>client(await headers(role,coverageOnly))
  const reception=await headers('reception'),desk=client(reception)
  const open=(fields:object={})=>desk(path+'/slots',{...slot,...fields},201)
  const load=async():Promise<PortalBoard>=>desk(path)
  return {owner,web,person,second,slot,identity,staff,desk,open,load,pool,url,reception}
}
