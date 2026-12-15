import type {PatientSummary} from './types.js'

// Only these application actions can be opened from the daily list.
export const todayActions = {
  replacement: {name:'Ersatztermine', action:'Ersatz planen', reference:'Serie'},
  followUp: {name:'Wiedervorlagen', action:'Antragsstand prüfen', reference:'Antrag'},
  draft: {name:'Eigene Entwürfe', action:'Weiter dokumentieren', reference:'Kontingent'},
  evaluation: {name:'Auswertungen', action:'Ziel auswerten', reference:'Ziel'},
} as const
export type TodaySource = keyof typeof todayActions

export interface TodayItem {
  source: TodaySource
  id: string
  moduleId: string
  patient: PatientSummary
  date: string
  reference: string
  start?: string
  caseId?: string
  form?: 'report' | 'session'
}
export interface TodayList {
  day: string
  items: TodayItem[]
  failed: TodaySource[]
}
