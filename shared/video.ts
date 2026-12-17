// SPDX-License-Identifier: AGPL-3.0-only
export const videoBilling = ['KV', 'Privat', 'Noch offen'] as const
export type VideoPhase = 'invited' | 'waiting' | 'admitted' | 'paused'
export interface VideoStatus {
  phase: VideoPhase | 'empty' | 'completed'
  room?: string
  generation?: string
  expires?: string
  // Only for the guest who entered the waiting area.
  code?: string
  // Only issued once to the inviting staff member.
  invitation?: string
  peer?: string
  admitted?: boolean
  connected?: boolean
}
