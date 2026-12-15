import type {PatientSummary} from './types.js'

export const quotaAdminFilters = ['all','due','today','pending','approved','rejected'] as const
export const quotaClinicalFilters = ['low','open','closed','report'] as const
export const quotaBoardFilters = [...quotaAdminFilters,...quotaClinicalFilters] as const
export type QuotaBoardFilter = typeof quotaBoardFilters[number]
export const quotaLowThreshold = 2

export interface QuotaBoardItem {
  patient: PatientSummary
  /** Application id, or the quota id for a series without an application. */
  rootId: string
  name: string
  date: string
  stage: string
  followUp?: string
  quotaId?: string
  approved?: number
  reviewOn?: string
  /** These five fields exist only for a series with complete clinical read access. */
  used?: number
  remaining?: number
  sessions?: number
  status?: 'Offen'|'Abgeschlossen'|'Abgebrochen'
  reportDue?: boolean
}

export interface QuotaBoard {
  today: string
  clinical: boolean
  items: QuotaBoardItem[]
  /** Counts after patient scope and search, before filter and page selection. */
  counts: Partial<Record<QuotaBoardFilter,number>>
  offset: number
  total: number
}
