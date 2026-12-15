import type {PatientSummary} from './types.js'

export type SearchArea='all'|'chart'|'documents'
export type SearchTarget={
  kind:'entry'|'amendment'|'document'
  id:string
  entryId?:string
  revision?:number
  line?:number
}
export interface SearchHit extends SearchTarget {
  patient:PatientSummary
  title:string
  scope?:'confidential'
  label:string
  createdAt:string
  excerpt:string
}
export interface SearchResult {
  items:SearchHit[]
  scanned:number
  next?:string
}

export interface PageText {
  page:number
  text:string
}

// Deliberately literal. All proposed values retain a matching line on this page.
export function suggestions(text:string) {
  return text.split('\n').flatMap((line,index)=>{
    const match=/^\s*(Datum|Ausstellungsdatum|Verordnungsdatum|Absender|Betreff|Aktenzeichen|Vorgangsnummer|Verordnungsnummer)\s*:\s*(.{1,140})$/iu.exec(line)
    return match && match[2].trim() ? [{line:index+1,field:match[1],value:match[2].trim()}] : []
  }).slice(0,20)
}
