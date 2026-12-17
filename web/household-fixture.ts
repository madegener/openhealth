// SPDX-License-Identifier: AGPL-3.0-only
import {weekExample} from './home-fixture.js'
import {emptyHousehold,receiveAppointment,setRule,trips} from '../shared/household.js'
import {defaultRule,originalSlot} from '../shared/household-rules.js'
import {exampleRides} from '../shared/household-rides.js'

export const password='Maja-Testmappe-8'
export function householdExample(){
  const folder=weekExample()
  const rule={...defaultRule(),button:true,light:true}
  folder.household=receiveAppointment(setRule(emptyHousehold(),rule),originalSlot)
  folder.rides=exampleRides(trips(folder.household)[0])
  return folder
}
