import type {ExerciseSheet} from './exercises.js'

export const proxyMinutes=[15,60,1440] as const
export interface PatientPractice {
  name:string
  appointments:boolean
  exercises:boolean
  network:boolean
}
export interface ProxyAccess {
  id:string
  expires:string
}
export interface ProxyStatus {
  active:ProxyAccess|null
  code?:string
}
export interface ProxyView {
  sheet:ExerciseSheet
  expires:string
  remainingMs:number
}
