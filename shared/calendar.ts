import type {AppointmentType} from './types.js'
import {plusDays} from './dates.js'

export interface WaitingRequest {
  id: string
  patientId: string
  seriesId?: string
  type: AppointmentType
  from: string
  to: string
  start: string
  end: string
  createdAt: string
  duration?: number
  preferredStaff?: string
  preferredRoom?: string
}

export interface Absence {
  id: string
  userId: string
  from: string
  to: string
}

export const maxBookings = 52
export const maxInterval = 12

// Keep the preview in sync with the server, including DST changes.
export function repeatDates(date:string,count:number,intervalWeeks:number) {
  return Array.from({length:count}, (_,i)=>plusDays(date,i*7*intervalWeeks))
}


export interface Opening {
  id:string
  userId:string
  date:string
  start:string
  end:string
  room:string
}
export const callbackOutcomes={
  later:'Noch einmal anrufen', missed:'Nicht erreicht', declined:'Platz abgelehnt', accepted:'Platz zugesagt',
} as const
export type CallbackOutcome=keyof typeof callbackOutcomes
export interface WaitingSuggestion {
  wish:WaitingRequest
  start:string
  end:string
  lastCall?:{id:string,outcome:CallbackOutcome,createdAt:string}
}
export interface OpeningDetail {
  opening:Opening
  suggestions:WaitingSuggestion[]
}
