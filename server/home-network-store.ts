// SPDX-License-Identifier: AGPL-3.0-only
import type {PoolClient} from 'pg'
import type {Envelope,Letter,ResponseBody,Ticket} from '../shared/home-network.js'
import {readJson,sealJson} from './data-protection.js'
import {audit} from './helpers.js'

// The existing proxy bucket holds short-lived patient-app grants. This
// discriminator keeps appointment invitations disjoint from exercise grants.
export type Invitation={
  kind:'network', id:string, patientId:string, patientRevision:number, issuer:string,
  appointmentId:string, practitioner:string, end:string, ticket:Ticket,
  code?:string, withdrawn?:string,
  incoming?:{
    via:'portal'|'manual', digest:string, letter:Letter, body:ResponseBody, receipt:Envelope,
    answeredBy?:string, entryId?:string,
  },
}
export type Row={id:string,patient_id:string,revision:number,encrypted:Buffer}
const key=(id:string)=>'extension/'+id

export function invitation(row:Row) {
  const grant=readJson<Invitation|{kind?:never}>(key(row.id),row.encrypted)
  if(grant.kind!=='network') return
  if(grant.id!==row.id || grant.ticket.id!==row.id || grant.patientId!==row.patient_id)
    throw Error('Unklare Zuordnung einer Einladung.')
  return grant
}
export async function insert(db:PoolClient,item:Invitation) {
  await db.query("INSERT INTO extension_records(id,feature,patient_id,encrypted) VALUES($1,'proxy',$2,$3)",
    [item.id,item.patientId,sealJson(key(item.id),item)])
  await audit(db,item.issuer,'network.invited',item.id,item.patientId)
}
export async function save(db:PoolClient,item:Invitation,actor:string,action:string) {
  await db.query("UPDATE extension_records SET encrypted=$2,revision=revision+1 WHERE id=$1 AND feature='proxy'",
    [item.id,sealJson(key(item.id),item)])
  await audit(db,actor,'network.'+action,item.id,item.patientId)
}
export async function withdraw(db:PoolClient,item:Invitation,actor:string) {
  item.withdrawn=new Date().toISOString()
  delete item.code
  await save(db,item,actor,'withdrawn')
}

// Called under the appointment write lock. Returning a moved appointment to
// its old time or patient must never revive an invitation. Status-only changes
// (arrival, completion) deliberately preserve access to a pending reply.
export async function withdrawForAppointment(db:PoolClient,patientId:string,id:string,actor:string) {
  const {rows}=await db.query<Row>(`SELECT id,patient_id,encrypted,revision FROM extension_records
    WHERE feature='proxy' AND patient_id=$1 ORDER BY id FOR UPDATE`,[patientId])
  for(const row of rows) {
    const item=invitation(row)
    if(item?.appointmentId===id && item.code) await withdraw(db,item,actor)
  }
}
