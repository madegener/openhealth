import type {Appointment, AppointmentType, Patient, User} from '../../shared/types'
import type {Practice} from '../../shared/practice'
import {AppointmentEditor} from './Editors'

type Props={
  seriesId:string, appointmentType:AppointmentType, patient:Patient, users:User[], practice:Practice,
  appointment?:Appointment, replaces?:Appointment, close:()=>void, saved:()=>void,
}

// Use the very same forms and appointment routes as the main calendar.
// The patient, type and series are fixed for the duration of this dialog.
export function SeriesBooking({seriesId,appointmentType,patient,users,practice,appointment,replaces,close,saved}:Props) {
  const draft=appointment ?? {
    seriesId,patientId:patient.id,type:appointmentType,replacesId:replaces?.id,
    userId:replaces?.userId,room:replaces?.room,date:replaces?.date,start:replaces?.start,end:replaces?.end,
  }
  return <AppointmentEditor draft={draft} fixedPatient={patient} users={users} practice={practice} close={close} saved={saved}/>
}
