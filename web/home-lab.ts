// SPDX-License-Identifier: AGPL-3.0-only
// Public constants for the self-contained exercise only. Never imported by the portal or reader.
import {issueTicket,offlineExamplePeriod} from '../shared/home-network.js'

export const examples={
  West:{id:'da47beff-4bd0-4222-8b84-e7bfa4400111',practice:'Praxis West',code:'ab71c5d8'.repeat(8),time:'10:30'},
  Nord:{id:'da47beff-4bd0-4222-8b84-e7bfa4400222',practice:'Physiotherapie Nord',code:'c0f55a73'.repeat(8),time:'08:15'},
}
export type Office=keyof typeof examples
export function invite(name:Office) {
  const {code,...info}=examples[name]
  return issueTicket({...info,...offlineExamplePeriod},code)
}
export const sampleReply={at:'2026-12-18T10:00:00Z',text:'Wir können beim Termin gemeinsam auf Ihren Tagesablauf schauen.',
  nextStep:'Bringen Sie dazu bitte die aktuelle Übungskarte mit.'}
