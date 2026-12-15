// SPDX-License-Identifier: AGPL-3.0-only
// Only the staff UI consumes this view. The public route exchanges Envelope only.
import type {ResponseBody} from './home-network.js'
import type {Issued} from './portfolio-format.js'

export type NetworkSlot={id:string,revision:number,day:string,time:string,expires:string}
export type NetworkThread={
  id:string, revision:number, day:string, time:string, expires:string,
  status:'active'|'withdrawn'|'recovered'|'expired'|'changed',
  incoming?:{
    question:string, receivedAt:string, via:'portal'|'manual',
    attachment?:{item:Issued,fingerprint:string},
    answer?:ResponseBody['answer'], recorded:boolean,
  },
}
export type NetworkView={
  practice:string, patientRevision:number, slots:NetworkSlot[], threads:NetworkThread[],
}
