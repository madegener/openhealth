import {uniqueFields} from './fields.js'
import {date8,finding,printable,requireMatch,small} from './finding.js'

export type {Finding} from './finding.js'
export const profile='GDT-2.1-6310/1'

/** One ASCII GDT 2.1 result with one measurement. */
export function parseResult(text:string) {
  const v=uniqueFields(text,['8000','8100','9206','9218','3000','3101','3102','3103','8402','6200','6201','8410','8420','8421'])
  const id=v['3000']
  const test=small.parse(v['8410'])
  requireMatch(v['8000']==='6310' && v['8100']===String(text.length).padStart(5,'0') &&
    v['9206']==='1' && v['9218']==='02.10' && /^[1-9]\d{0,9}$/.test(id) &&
    /^(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(v['6201']) && test.length<=20 &&
    /^[A-Z0-9]{5}$/.test(v['8402']) && /^-?\d+(?:\.\d+)?$/.test(v['8420']))
  const date=date8(v['6200'],true)
  return finding({
    external:id, firstName:printable(28).parse(v['3102']), lastName:printable(28).parse(v['3101']),
    birthDate:date8(v['3103'],true), date, reference:[id,date,v['6201'],v['8402'],test].join(':'),
    label:'GDT · '+test, value:v['8420']+' '+v['8421'],
  })
}
