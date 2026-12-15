import type { User } from '../shared/types.js'
import { ApiError } from './helpers.js'

// Scoped accounts may have fewer privileges than the assigned roles. A role grant
// cannot turn a limited account into a manager or grant practice-wide access.
const scopedRights = new Set([
  'core.documents.confidential.read','core.documents.confidential.write',
  'core.patients.read', 'core.calendar.read', 'core.calendar.manage', 'core.records.read',
  'core.records.write', 'core.documents.read', 'core.documents.write', 'core.ai.use', 'core.export.run',
])
function compatible(permission: string) {
  return !permission.startsWith('core.') || scopedRights.has(permission)
}
export function restrictCoverage(user: User) {
  if (user.coverageOnly || user.teamOnly) user.permissions = (user.permissions ?? []).filter(compatible)
}

export function assertCoverageRoles(permissions: string[]) {
  if (permissions.some(p => p !== 'core.patients.write' && !compatible(p))) {
    throw new ApiError(409, 'Verwaltungs- und Protokollrechte sind mit eingeschränktem Patientenzugriff nicht kombinierbar.')
  }
}
