import type { DocumentInfo } from './practice.js'

export type DocumentState = 'pending' | 'blocked' | 'released' | 'rejected'

export interface ChartDocument extends DocumentInfo {
  authorId:string
  scope?:'confidential'
  state: DocumentState
  issue: string | null
  version: number
  revision: number
  seriesId: string
  sha256: string
  source: string
  reviewedAt: string | null
  reviewer: string | null
}

export type DocumentReview =
  | {decision:'release',revision:number,confirmed:true,source:string}
  | {decision:'reject',revision:number,reason:string}

export interface DocumentTransfer {
  revision:number
  patientId:string
  reason:string
  confirmed:true
}

export interface DocumentEvent {
  id:string
  action:'release'|'reject'|'reassign'
  patientId:string
  nextPatientId:string|null
  authorName:string
  createdAt:string
  source:string
  reason:string|null
}

export const maxDocumentBytes=10*1024*1024
export const documentExtensions='.pdf,.png,.jpeg,.jpg'

export interface DocumentIntake {
  firstName:string
  lastName:string
  birthDate:string
  scope:'general'|'confidential'
  filename:string
  sha256:string
  confirmed:true
}

export type IntakeResult = {duplicate:true} | {duplicate:false,token:string}
