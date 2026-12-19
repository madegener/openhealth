import {z} from 'zod'
import {strictJson} from '../strict-json.js'
import {day,external,finding,payload,printable,requireMatch} from './finding.js'

export type {Finding} from './finding.js'
export const profile='FHIR-R4-observation/1'

const bundle=z.strictObject({
  resourceType:z.literal('Bundle'),type:z.literal('collection'),entry:z.tuple([
    z.strictObject({fullUrl:z.string(),resource:z.strictObject({
      resourceType:z.literal('Patient'),id:external,birthDate:day,
      name:z.tuple([z.strictObject({family:printable(100),given:z.tuple([printable(100)])})]),
    })}),
    z.strictObject({fullUrl:z.string(),resource:z.strictObject({
      resourceType:z.literal('Observation'),id:external,status:z.literal('final'),
      subject:z.strictObject({reference:z.string()}),effectiveDateTime:day,
      code:z.strictObject({text:printable(100)}),valueString:printable(500),
    })}),
  ]),
})

export function parseObservation(text:string,base:string) {
  const [patient,note]=bundle.parse(strictJson(payload.parse(text))).entry
  const p=patient.resource,o=note.resource
  const url=new URL(base)
  requireMatch(url.protocol==='https:' && !url.username && !url.password &&
    !url.search && !url.hash && url.href===base && base.endsWith('/'))
  requireMatch(patient.fullUrl===base+'Patient/'+p.id && note.fullUrl===base+'Observation/'+o.id &&
    o.subject.reference===patient.fullUrl)
  return finding({external:p.id,firstName:p.name[0].given[0],lastName:p.name[0].family,birthDate:p.birthDate,
    reference:o.id,date:o.effectiveDateTime,label:'FHIR · '+o.code.text,value:o.valueString})
}
