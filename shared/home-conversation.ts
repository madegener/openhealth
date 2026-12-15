// SPDX-License-Identifier: AGPL-3.0-only
import {z} from 'zod'
import {demand,type Verified} from './portfolio-copy.js'
import {envelopeSchema,letterSchema,readAnswer,readLetter,sealLetter,ticketSchema,verifyTicket,
  type Envelope,type ResponseBody,type Ticket} from './home-network.js'

// Priority is the order in this private list. A selection is never persisted.
const question=z.strictObject({id:z.uuid(),text:letterSchema.shape.question,discussed:z.boolean(),
  memo:z.string().max(1500),agreedStep:z.string().max(500)})
const exchange=z.strictObject({questionId:z.uuid(),ticket:ticketSchema,code:z.string().regex(/^[a-f0-9]{64}$/),
  letterId:z.uuid(),file:envelopeSchema,attachment:z.uuid().optional(),receipt:envelopeSchema.optional()})
export const conversationSchema=z.strictObject({questions:z.array(question).max(200),exchanges:z.array(exchange).max(500)})
  .refine(c=>new Set(c.questions.map(q=>q.id)).size===c.questions.length&&
    new Set(c.exchanges.map(x=>x.ticket.id)).size===c.exchanges.length&&
    new Set(c.exchanges.map(x=>x.letterId)).size===c.exchanges.length)
export type ConversationState=z.infer<typeof conversationSchema>
export type Question=z.infer<typeof question>
export type Exchange=z.infer<typeof exchange>
export const emptyConversation=():ConversationState=>({questions:[],exchanges:[]})
export function newQuestion(text:string):Question {
  const result=question.safeParse({id:crypto.randomUUID(),text:text.trim(),discussed:false,memo:'',agreedStep:''})
  demand(result.success,'Bitte eine Frage mit höchstens 500 Zeichen eingeben.')
  return result.data
}
export function eligible(copies:Verified[]) {
  return copies.filter(c=>!c.item.corrects&&!copies.some(x=>x.item.corrects===c.item.id))
}
export type Selection={id:string,attachment?:string}
export function choose(state:ConversationState,copies:Verified[],selection:Selection[]) {
  const entries=state.questions.filter(q=>selection.some(s=>s.id===q.id))
  demand(entries.length>0&&entries.length===selection.length,'Fragen einzeln auswählen.')
  return entries.map(q=>{
    const ref=selection.find(s=>s.id===q.id)!.attachment
    const copy=ref?eligible(copies).find(c=>c.item.id===ref):undefined
    demand(!ref||copy,'Anlage fehlt oder hat eine Berichtigung. Bitte getrennt mit allen Nachträgen weitergeben.')
    return {text:q.text,copy}
  })
}
export function printable(items:ReturnType<typeof choose>,render:(c:Verified)=>string) {
  return ['Gesprächsliste',...items.map((item,i)=>String(i+1)+'. '+item.text+
    (item.copy?'\n\nAnlage\n'+render(item.copy):''))].join('\n\n')
}
export async function destination(state:ConversationState,input:unknown,code:string) {
  const ticket=await verifyTicket(input,code)
  demand(Date.parse(ticket.expires)>Date.now(),'Die Einladung ist abgelaufen.')
  demand(!state.exchanges.some(x=>x.ticket.id===ticket.id),
    'Einladung bereits verwendet. Für eine Wiederholung dieselbe Datei unter „Meine Terminfragen“ speichern.')
  return ticket
}
export async function sendQuestion(state:ConversationState,copies:Verified[],selection:Selection[],target:Ticket,code:string) {
  demand(selection.length===1,'Genau eine Frage für diesen Termin auswählen.')
  demand(state.exchanges.length<500,'Die Mappe enthält bereits 500 Terminfragen.')
  const ticket=await destination(state,target,code)
  const [{text,copy}]=choose(state,copies,selection)
  // No diary, priority, private identifiers or follow-up fields enter the transport.
  const letterId=crypto.randomUUID()
  const file=await sealLetter(ticket,code,{id:letterId,question:text,...(copy?{attachment:copy.signed}:{})})
  const sent:Exchange={ticket,code,file,letterId,questionId:selection[0].id,...(copy?{attachment:copy.item.id}:{})}
  return {state:{...state,exchanges:[sent,...state.exchanges]},file}
}
export async function response(x:Exchange,file:Envelope) {
  const body=await readAnswer(x.ticket,x.code,file)
  demand(body.letterId===x.letterId,'Der Beleg gehört zu einer anderen Nachricht.')
  demand(!body.answer||Date.parse(body.answer.at)>=Date.parse(body.receivedAt),'Zeit der Antwort prüfen.')
  return body
}
export async function accept(state:ConversationState,input:unknown):Promise<ConversationState> {
  const parsed=envelopeSchema.safeParse(input)
  demand(parsed.success,'Bitte einen verschlüsselten Beleg auswählen.')
  const file=parsed.data,x=state.exchanges.find(v=>v.ticket.id===file.ticketId)
  demand(x,'In der Mappe fehlt die zugehörige Terminfrage.')
  const next=await response(x,file)
  if(x.receipt) {
    const current:ResponseBody=await response(x,x.receipt)
    demand(next.receivedAt===current.receivedAt,'Widersprüchliche Eingangszeit.')
    if(!next.answer)return state
    if(current.answer){
      demand(JSON.stringify(next.answer)===JSON.stringify(current.answer),'Widersprüchliche Antwort.')
      return state
    }
  }
  return {...state,exchanges:state.exchanges.map(y=>y===x?{...x,receipt:file}:y)}
}
export async function validateConversation(state:ConversationState,copies:Verified[]) {
  for(const x of state.exchanges) {
    const body=await readLetter(x.ticket,x.code,x.file)
    const q=state.questions.find(v=>v.id===x.questionId)
    demand(q&&q.text===body.question&&x.letterId===body.id,'Die Frage stimmt nicht mehr mit der Ausgabe überein.')
    const attachment=copies.find(c=>c.item.id===x.attachment)
    demand(!x.attachment||attachment,'Anlage fehlt.')
    demand(JSON.stringify(body.attachment)===JSON.stringify(attachment?.signed),'Abweichende Anlage.')
    if(x.receipt)await response(x,x.receipt)
  }
}
