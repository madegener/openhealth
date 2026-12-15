import type { User } from './types.js'

export interface Permission {
  id: string
  name: string
  group: string
  requires: string[]
}

export interface AccessRole {
  id: string
  name: string
  permissions: string[]
  builtIn: boolean
  userCount: number
}

export interface AccessOverview {
  roles: AccessRole[]
  permissions: Permission[]
  managementEnabled: boolean
}

export interface ActiveSession {
  id: string
  userId: string
  userName: string
  device: string
  createdAt: string
  lastActivity: string
  idleUntil: string
  expiresAt: string
  current: boolean
}

export interface Credential {
  type: string
  label: string
  createdAt: string | null
}

export type UserResult = User & { temporaryPassword?: string, warning?: string }

export function can(user: User, permission: string) {
  return user.active && user.permissions?.includes(permission) === true
}

// No implicit elevation through the legacy role label.
export function canAssign(actor: User, permissions: string[]) {
  return actor.active && permissions.every(permission => can(actor, permission))
}

// Include prerequisites transitively. The server validates every resulting id.
export function withRequirements(ids: string[], permissions: Permission[]) {
  const catalog = new Map(permissions.map(item => [item.id, item.requires]))
  const result = new Set(ids)
  for (const id of result) {
    for (const required of catalog.get(id) ?? []) result.add(required)
  }
  return [...result].sort()
}
