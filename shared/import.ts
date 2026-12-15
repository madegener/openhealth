export const importKinds = ['patient', 'appointment', 'entry', 'document', 'module', 'unknown'] as const
export type ImportKind = typeof importKinds[number]
export const importLabels: Record<ImportKind,string> = {
  patient:'Personen', appointment:'Termine', entry:'Akteneinträge', document:'Anhänge', module:'Moduleinträge', unknown:'Sonstige',
}
export type ImportStatus = 'ready' | 'existing' | 'duplicate' | 'error' | 'imported'
export interface ImportItem {
  row:number // one-based position in source
  key:string
  kind:ImportKind
  status:ImportStatus
  message:string
  targetId?:string
  patientId?:string
  sha256?:string
  verifiedSha256?:string
}
export interface ImportCount {
  kind:ImportKind
  source:number
  before:number
  after:number // projected total for previews
  added:number // projected additions for previews
  existing:number
  deferred:number
}
export interface ImportReport {
  source:string
  digest:string
  token:string
  committed:boolean
  counts:ImportCount[]
  items:ImportItem[]
}
