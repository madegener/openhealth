import {uniqueFields} from './fields.js'
import {date8,external,finding,printable,small} from './finding.js'

export type {Finding} from './finding.js'
export const profile='LDT-3.2.18-fields/1'

/** One laboratory field group, without LDT transport or object envelopes. */
export function parseResult(text:string) {
  const v=uniqueFields(text,['3000','3101','3102','3103','8311','8302','8410','8411','8420','8421'])
  const test=small.max(20).parse(v['8410'])
  return finding({
    external:external.parse(v['3000']), firstName:printable(45).parse(v['3102']), lastName:printable(45).parse(v['3101']),
    birthDate:date8(v['3103']), date:date8(v['8302']), reference:external.parse(v['8311'])+':'+test,
    label:'LDT · '+v['8411'], value:v['8420']+' '+v['8421'],
  })
}
