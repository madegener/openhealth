// SPDX-License-Identifier: AGPL-3.0-only
// Only these two file shapes cross between the calendar portal and Home.
// Local times use Europe/Berlin. No private calendar or booking credentials.
import {z} from 'zod'

const day=z.iso.date().refine(value=>value>='0001-01-01')
const time=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const stamp=z.strictObject({day,time})
const synthetic=z.literal(true)
export const wishFileSchema=z.strictObject({
  format:z.literal('openhealth-wish-v1'),synthetic,day,start:time,end:time,
}).refine(value=>value.start<value.end)
export type WishFile=z.infer<typeof wishFileSchema>

export const appointmentFileSchema=stamp.extend({
  format:z.literal('openhealth-appointment-v1'),synthetic,
  id:z.uuid().refine(s=>s===s.toLowerCase()),revision:z.int().positive(),
  status:z.enum(['confirmed','proposed','cancelled']),proposal:stamp.optional(),
}).refine(a=>a.status==='proposed'?!!a.proposal&&(a.day!==a.proposal.day||a.time!==a.proposal.time):!a.proposal)
export type AppointmentFile=z.infer<typeof appointmentFileSchema>
