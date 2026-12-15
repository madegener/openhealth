export const exitFormat = 'openhealth-exit-v1'
export interface ExitInventory {
  format: typeof exitFormat
  schema: number
  version: string
  counts: {
    patients: number
    appointments: number
    entries: number
    amendments: number
    documents: number
    quarantined: number
    moduleEntries: number
    modules: number
    drafts: number
    tasks: number
  }
  documentBytes: number
}
export interface ExitReceipt extends ExitInventory {
  exportId: string
  createdAt: string
  sha256: string
  verifiedAt: string
}
