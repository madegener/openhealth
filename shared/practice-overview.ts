export interface CalendarTotals {
  windows:number
  occupied:number
  bookings:number
  cancellations:number
  shortNotice:number
  refilled:number
  partial:number
  gaps:number
  moved:number
  releasedMinutes:number
  refilledMinutes:number
  gapMinutes:number
  capacityMinutes:number
  occupiedMinutes:number
  freeMinutes:number
}
export interface Outstanding {
  moduleId:string
  asOf:string
  count:number
  cents:number
  overdue:number
  overdueCents:number
  refunds:number
  refundCents:number
}
export interface PracticeReport {
  from:string
  to:string
  generatedAt:string
  defaults:boolean
  totals:CalendarTotals
  days:(CalendarTotals & {date:string})[]
  outstanding?:Outstanding
}
export const maxOverviewDays=92
