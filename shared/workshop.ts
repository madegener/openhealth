import type {Finding} from './rehearsal.js'

export const devices={desktop:'Desktop',tablet:'Tablet'}
export type Device=keyof typeof devices
export const steps={
  order:['Verordnung A','Eine neue Verordnung mit sechs Einheiten anlegen. Die Kontrollserie B unberührt lassen.'],
  slots:['Terminserie','Sechs Termine in der Vergangenheit mit Raum und Behandler planen.'],
  first:['Erste Sitzung','Ziel, Verlauf und Übung dokumentieren. Auch nach erneutem Speichern nur eine Sitzung zählen.'],
  replacement:['Absage und Ersatz','Den zweiten Termin absagen und aus der Absage einen Ersatztermin für die Vertretung anlegen.'],
  substitute:['Vertretung','Den Zugriff befristen. Die Vertretung dokumentiert den Ersatztermin mit ihrem eigenen Konto.'],
  addendum:['Nachtrag','An der Ersatzsitzung einen Nachtrag zur Übung ergänzen und den Originaltext prüfen.'],
  ended:['Zugriff beendet','Die Freigabe beenden und mit dem Vertretungskonto prüfen, dass die Akte gesperrt ist.'],
  course:['Verlauf','Übungsplan und Zwischenbefund erfassen. Die übrigen vier Sitzungen dokumentieren.'],
  finish:['Bericht und Abschluss','Sechs Nachweise mit der Leistungsliste abgleichen, Bericht speichern und Serie abschließen.'],
  control:['Kontrollserie B','Die zweite Serie hat weiterhin drei verordnete Einheiten, keine Termine, Warteplätze oder Einträge.'],
} as const
export type Step=keyof typeof steps
export const stepIds=Object.keys(steps) as Step[]
export type Observation={device:Device,step:Step,occurrences:number,expected:string}
type Review={minutes:number,actions:number,at:string,by:string,hash:string}
export type PracticeCase={
  device:Device,observer:string,patientId:string,controlId:string,startedAt:string,
  review?:Review,previous?:Review[],
  live?:{hash:string,checks:Record<Step,boolean>,confirmed:number,seriesId?:string},
}
export const caseName=(id:string)=>'Testfall-'+id.slice(0,8)
export const ready=(item:PracticeCase)=>stepIds.every(id=>item.live?.checks[id])
export const reviewed=(item:PracticeCase)=>!!item.review && ready(item) && item.review.hash===item.live?.hash
export function priorities(findings:Finding[]) {
  const order=['critical','high','medium','low']
  return findings.filter((f):f is Finding & {observed:Observation}=>!!f.observed)
    .sort((a,b)=>b.observed.occurrences-a.observed.occurrences || order.indexOf(a.severity)-order.indexOf(b.severity))
    .slice(0,3)
}
