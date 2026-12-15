// SPDX-License-Identifier: AGPL-3.0-only
// The offline workshop and the server use exactly the same transition rules.
export const bookingStates=['Gebucht','Warteliste','Abgesagt','Nachgerückt'] as const
export type BookingStatus=typeof bookingStates[number]
export type SeatState={booked:string[],waiting:string[]}
export type SeatAction='book'|'wait'|'cancel'|'promote'
export class SeatError extends Error {}
export type Slot={
  slot:string,capacity:number,booked:number,waiting:number,
  own?:{id:string,status:Exclude<BookingStatus,'Abgesagt'>,position?:number},
}
export type ReservationUpdate={
  from:string,to:string,sha256:string,capacity:number,waitlist:boolean,addedFields:string[],blocked?:string,
}

export function reserve(state:SeatState,action:SeatAction,person:string,capacity:number,waitlist:boolean)
    :{state:SeatState,status:BookingStatus} {
  const {booked,waiting}=state
  if (!Number.isInteger(capacity) || capacity<1 || capacity>100 || booked.length>capacity ||
      (!waitlist && waiting.length) || !person || new Set([...booked,...waiting]).size!==booked.length+waiting.length) {
    throw new SeatError('Platzgrenze oder Belegung prüfen.')
  }
  const known=booked.includes(person) || waiting.includes(person)
  switch (action) {
    case 'cancel':
      if (!known) throw new SeatError('Keine aktuelle Anmeldung vorhanden.')
      return {state:{booked:booked.filter(id=>id!==person),waiting:waiting.filter(id=>id!==person)},status:'Abgesagt'}
    case 'promote':
      if (waiting[0]!==person || booked.length>=capacity) throw new SeatError('Nachrücken ist derzeit nicht möglich.')
      return {state:{booked:[...booked,person],waiting:waiting.slice(1)},status:'Nachgerückt'}
    case 'book':
    case 'wait':
      if (known) throw new SeatError('Für diesen Termin besteht bereits eine Anmeldung.')
      if (booked.length<capacity && !waiting.length) return {state:{booked:[...booked,person],waiting},status:'Gebucht'}
      if (action==='wait' && waitlist) return {state:{booked,waiting:[...waiting,person]},status:'Warteliste'}
      throw new SeatError('Kein frei buchbarer Platz. Bitte die Belegung aktualisieren.')
  }
}
