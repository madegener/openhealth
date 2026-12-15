import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import type {TestContext} from 'node:test'
import {calendarDate} from '../shared/dates.js'
import {testServer} from './testing.js'
import {testProvider} from './test-provider.js'

export async function exerciseFixture(t:TestContext) {
  const {url,login,pool}=await testServer(t,false,testProvider,true)
  const owner=await login()
  function client(headers:Record<string,string>) {
    return async (path:string,body?:object,status=200,method=body?'POST':'GET')=>{
      const response=await fetch(url+path,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
      const reply=response.status===204?undefined:await response.json()
      assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(reply))
      return reply
    }
  }
  const call=client(owner)
  const base='/modules/physiotherapy'
  await call(base+'/install',{})
  await call(base+'/activate',{})
  const person=await call('/patients',{firstName:'Maja',lastName:'Testfall',birthDate:'1996-06-05'},201)
  const other=await call('/patients',{firstName:'Maja',lastName:'Testfall',birthDate:'1985-11-25'},201)
  const patient='/patients/'+person.id
  const path=base+patient
  const date=calendarDate()
  const entry=(formId:string,values:object)=>call(path+'/entries',{formId,values},201)
  const order={title:'Verordnung Nord',prescribed:date,units:6,treatment:'Krankengymnastik'}
  const control=await entry('series',{...order,title:'Kontrollfall',units:3})
  const {id:series}=await entry('series',order)
  const {user}=await call('/me')
  const slot=await call('/appointments',{date,type:'Behandlung',start:'10:00',end:'10:30',room:'West',
    patientId:person.id,userId:user.id,seriesId:series},201)
  const {id:sessionId}=await entry('session',{date,series,notes:'Interne Notiz',appointment:slot.id,appointmentRevision:slot.revision,evidence:'Bestätigt'})
  const plan=(exercises:string)=>entry('plan',{date,series,exercises,frequency:'Probewert'})
  const a=await plan('Plan A · Testkarte')
  const endpoint=path+'/series/'+series
  const exercises=endpoint+'/exercises'
  const voice=endpoint+'/voice'
  const portal=(body:object,status=200)=>client({})('/exercises/access',body,status)
  const release=(planId:string,previous:string|null=null,portal=true)=>({action:'release',planId,previous,portal,expires:date,confirmed:true})
  const preview=(text:string)=>({action:'preview',sessionId,text})
  const confirm=(ticket:string)=>({action:'confirm',ticket,confirmed:true})
  async function staff(role:string,coverageOnly=false) {
    const keycloakId=randomUUID()
    const {id}=await call('/users',{name:role,email:keycloakId+'@example.invalid',keycloakId,roles:[role],coverageOnly},201)
    return {id,signIn:async()=>client(await login(keycloakId))}
  }
  return {url,pool,owner,call,portal,staff,path,exercises,voice,release,preview,confirm,sessionId,plan,a,control,person,other,patient}
}
