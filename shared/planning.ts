export type Restriction = {kind:'room',room:string} | {kind:'morning',userId:string,until:string}
export type PlanInput = {week:string,variants:[Restriction,Restriction]}
export type Place = {date:string,start:string,end:string,room:string,location:string}
export type Displacement = {
  id:string
  revision:number
  patientName:string
  staff:string
  source:Place
  reason:string
  alternative?:Place
  blocked?:string
}
export type Variant = {
  label:string
  kept:number
  replaceable:number
  freeRoomMinutes:number
  extraTravelMinutes:number
  affected:Displacement[]
}
export type Comparison = {
  token:string
  expiresAt:number
  total:number
  freeRoomMinutes:number
  travelMinutes:number
  variants:Variant[]
}
export type WorkProposal = {
  approval:string
  due:string
  owner:string
  index:number
  ordering:'chronological'|'without-place'
  mode:'rules'|'local'|'fallback'
  tasks:{id:string,existing:boolean}[]
}
