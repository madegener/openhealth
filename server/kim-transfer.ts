// SPDX-License-Identifier: AGPL-3.0-only
import {createHash} from 'node:crypto'
import {z} from 'zod'
import {digest,letter,mailbox,type KimLetter,type Mailbox} from '../shared/kim.js'
import {dataKey,open,seal} from './data-protection.js'
import {ApiError} from './helpers.js'

// Only an authenticated test file can cross the two lab installations.
// The shared test key proves integrity within this pair, never a QES.
const context='openhealth-kim-labor-v1'
const packet=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('letter'),letter}),
  z.strictObject({type:z.literal('receipt'),from:mailbox,to:mailbox,id:z.uuid(),digest}),
])
type Packet=z.infer<typeof packet>
export const fingerprint=(message:KimLetter)=>createHash('sha256').update(JSON.stringify(letter.parse(message))).digest('hex')
export const receiptFor=(message:KimLetter)=>({
  type:'receipt' as const,from:message.to,to:message.from,id:message.id,digest:fingerprint(message),
})

export function kimTransport() {
  const {OPENHEALTH_KIM_LAB_MAILBOX:office,OPENHEALTH_KIM_LAB_KEY:secret}=process.env
  const local=!office && !secret
  const invalid=()=>new ApiError(400,'Testdatei, Prüfsiegel oder Zielpostfach ungültig.')
  const parsed=mailbox.safeParse(office)
  let key:Buffer|undefined
  if(!local) {
    if(!parsed.success || !secret || !/^[0-9a-f]{64}$/i.test(secret) || dataKey(secret).equals(dataKey()))
      throw new ApiError(503,'Für zwei Testsysteme Postfach und separaten Testschlüssel konfigurieren.')
    key=dataKey(secret)
  }
  const boxes:Mailbox[]=local ? mailbox.options : [parsed.data!]
  function check(value:Packet,field:'from'|'to') {
    const address=value.type==='letter'?value.letter[field]:value[field]
    if(!boxes.includes(address)) throw invalid()
    return value
  }
  return {
    boxes,paired:!local,
    pack(value:Packet) {
      if(!key) throw invalid()
      const body=check(packet.parse(value),'from')
      return seal(context,Buffer.from(JSON.stringify(body)),key).toString('base64url')
    },
    unpack(file:string) {
      if(!key) throw invalid()
      try {
        const bytes=Buffer.from(file,'base64url')
        if(bytes.toString('base64url')!==file) throw invalid()
        return check(packet.parse(JSON.parse(open(context,bytes,key).toString())),'to')
      } catch {throw invalid()}
    },
  }
}
