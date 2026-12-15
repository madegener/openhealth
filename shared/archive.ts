export type AmendmentKind = 'correction' | 'addendum'

export interface Amendment {
  id: string
  patientId: string
  entryId: string
  moduleId: string | null
  authorId: string
  authorName: string
  createdAt: string
  kind: AmendmentKind
  reason: string
  content: string
}
