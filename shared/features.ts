import type {User} from './types.js'
export const features=['portal','exercises','voice','visits','sites','handover','planning','assistant','marketplace','patientApp','devices','maintenance','kim'] as const
export type Feature=typeof features[number]
export function featureEnabled(user:User,feature:Feature) {
  return !user.disabledFeatures?.includes(feature)
}
