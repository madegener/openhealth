import {orderSchema,type Catalog,type RecordState} from '../hmv/model.js'
import {evaluate} from '../hmv/rules.js'

export const profile='Muster-13/1'
export {orderSchema,fresh,emptyLine,changeGroup} from '../hmv/model.js'
export type {Order,Catalog,RecordState,Group,Remedy,Person,Issue,Receipt,Approval,Need,Frequency,Line} from '../hmv/model.js'
export type {Message} from '../hmv/rules.js'
export {correct,findCases,ageFits,blankPossible,diagnosisMatches} from '../hmv/rules.js'

/** Validate the order before applying the shared rules to a trusted catalog and history. */
export function checkOrder(input:unknown,catalog:Catalog,state:RecordState) {
  return evaluate(orderSchema.parse(input),catalog,state)
}
