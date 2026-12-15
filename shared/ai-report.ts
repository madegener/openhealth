export type ReportSource =
  | {kind:'entry',id:string}
  | {kind:'document',id:string,revision:number}
  | {kind:'note',text:string}

export type ReportPassage = {
  text:string
  original:string
  quote:string
  token:string
}

export type ReportResult = ReportPassage | {gap:string}
