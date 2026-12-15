export interface ExerciseSheet {
  version:number
  date:string
  exercises:string
  frequency?:string
}
export interface ExerciseFeedback {
  id:string
  kind:'question'|'feedback'
  text:string
  at:string
  answer?:string
  answeredAt?:string
}
export interface ExerciseRelease extends ExerciseSheet {
  id:string
  planId:string
  expires:string
  portal:boolean
  status:'current'|'replaced'|'expired'|'withdrawn'|'amended'
  feedback:(ExerciseFeedback & {origin:'portal'|'manual',answeredBy?:string})[]
}
export interface ExerciseView {
  version:number
  date:string
  expires:string
  shareable?:boolean
  status:'current'|'replaced'
  exercises?:string
  frequency?:string
  feedback:ExerciseFeedback[]
}
export interface VoicePreview {
  ticket:string
  kind:'addendum'|'task'|'plan'
  person:string
  target:string
  content:string
  expires:string
}
export interface VoiceTask {
  id:string
  date:string
  text:string
  done:boolean
}
