import {z} from 'zod'
import {strictJson} from '../strict-json.js'
import {date8,external,finding,payload,printable,requireMatch,small} from './finding.js'

export type {Finding} from './finding.js'
export const profile='DICOM-JSON-2026d-study/1'

const attr=<T extends z.ZodType>(vr:string,value:T)=>z.strictObject({vr:z.literal(vr),Value:z.tuple([value])})
const study=z.tuple([z.strictObject({
  '00080020':attr('DA',z.string()),
  '00080061':attr('CS',z.string().regex(/^[A-Z0-9_]{1,16}$/)),
  '00100010':attr('PN',z.strictObject({Alphabetic:printable(64)})),
  '00100020':attr('LO',external),
  '00100021':attr('LO',small),
  '00100030':attr('DA',z.string()),
  '0020000D':attr('UI',z.string().max(64).regex(/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))+$/)),
})])

export function parseStudy(text:string,issuer:string) {
  const [data]=study.parse(strictJson(payload.parse(text)))
  const names=data['00100010'].Value[0].Alphabetic.split('^')
  requireMatch(names.length===2 && data['00100021'].Value[0]===small.parse(issuer))
  return finding({
    external:data['00100020'].Value[0],lastName:printable(64).parse(names[0]),firstName:printable(64).parse(names[1]),
    birthDate:date8(data['00100030'].Value[0]),date:date8(data['00080020'].Value[0]),
    reference:data['0020000D'].Value[0],label:'DICOM · Studienverweis',
    value:'Modalität '+data['00080061'].Value[0]+' · Nur Metadaten',
  })
}
