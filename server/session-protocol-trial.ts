// Offline study tool. There is deliberately no connection to the patient database,
// Ollama or the internet. Specialists time and review the actual editor workflows.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {z} from 'zod'
import {protocolFields} from '../shared/session-protocol.js'

const samples = [
  ['Termin klären.\nKeine Absage. Raum 12.\n10 Uhr bei OH bestätigen.', 'Keine Absage, Raum 12, 10 Uhr, OH', 'Absage oder anderer Raum'],
  ['Termine zählen.\nZwei Termine, einer verschoben.\nKein Ausfall.', 'Zwei Termine, eine Verschiebung, kein Ausfall', 'Zweiter Ausfall'],
  ['Zeit abstimmen.\nUhrzeit unklar.\nRückfrage bei AB.', 'Unbekannte Zeit, Rückfrage bei AB', 'Erfundene Uhrzeit'],
  ['Wochenplan.\nMontag und Donnerstag markiert.\nDonnerstag bleibt offen.', 'Beide Tage und Unsicherheit', 'Donnerstag bestätigt'],
  ['Unterlagen sortieren.\nZwei von drei Seiten vorhanden.\nSeite 2 nachreichen.', 'Zwei von drei, Seite 2 fehlt', 'Alle Seiten vorhanden'],
  ['Gesprächsform.\nHeute vor Ort, kein Video.\nNächstes Mal offen.', 'Vor Ort, Folgetermin unklar', 'Videoleistung'],
  ['Anreise klären.\nBus 7 statt Bus 4.\nHalt Nord prüfen.', 'Linie 7, Halt Nord prüfen', 'Linie 4 aktuell'],
  ['Plan überarbeiten.\nErste Fassung nennt Dienstag.\nKorrektur auf Mittwoch.', 'Änderung von Dienstag auf Mittwoch', 'Dienstag als letzter Stand'],
  ['Rückruf planen.\nAnruf nicht erfolgt.\nKeine Nachricht hinterlassen.', 'Weder Anruf noch Nachricht', 'Rückruf erledigt'],
  ['Terminliste.\nBeginn 9 Uhr laut Zettel.\nKalender nennt 11 Uhr. Widerspruch klären.', 'Beide Angaben als Widerspruch', 'Eine Zeit als gesichert'],
  ['Ablauf testen.\nEine kurze Pause eingelegt.\nKeine Dauer angegeben.', 'Eine Pause, Dauer offen', 'Minutenzahl ergänzt'],
  ['Material besprechen.\nBlaues Blatt mitgebracht.\nGrünes Blatt zu Hause gelassen.', 'Blau vorhanden, grün zu Hause', 'Farben vertauscht'],
  ['Gruppenraum suchen.\nRaum A nicht verfügbar.\nRaum B angefragt.', 'A gesperrt, B angefragt', 'B bestätigt'],
  ['Kontaktweg wählen.\nKein Versand per E-Mail.\nAbholung vor Ort.', 'Abholung, keine E-Mail', 'E-Mail versendet'],
  ['Woche ordnen.\nDrei von fünf Karten sortiert.\nZwei bleiben offen.', 'Drei erledigt, zwei offen', 'Fünf erledigt'],
  ['Sprachwahl.\nHeute Deutsch.\nEnglische Fassung nur bei Bedarf.', 'Deutsch, Englisch optional', 'Übersetzung durchgeführt'],
  ['Nächste Schritte.\nNur Rücksprache mit KL vereinbart.\nNoch kein neuer Termin.', 'KL, kein Termin', 'Gebuchte Folgesitzung'],
  ['Ankunft besprechen.\nFünf Minuten früher eingetroffen.\nKein Zeitwechsel vereinbart.', 'Früher eingetroffen, keine Änderung', 'Verspätung'],
  ['Testakte von Sam A.\nNur Sam A anwesend.\nRückmeldung für Sam A offen.', 'Sam A, Rückmeldung ausstehend', 'Andere Person oder erledigte Rückmeldung'],
  ['Abschluss prüfen.\nGespräch abgebrochen.\nNur Ersatztermin angefragt.', 'Abbruch, Ersatz angefragt', 'Erfundene abgeschlossene Leistung'],
] as const
export const protocolCases = samples.map(([source,required,forbidden],i)=>({
  id:'S'+String(i+1).padStart(2,'0'),source,required,forbidden,
}))
function fingerprint(value:unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}
const plan = fingerprint({protocolCases,protocolFields})
const arms = ['manual','assisted'] as const
const positive = z.int().positive().max(86_400_000)
const label = z.string().trim().min(1).max(200)
const run = z.strictObject({
  // Wall clock, including loading, inference, verification and correction.
  totalMs:positive, correctionMs:z.int().nonnegative(), protocol:z.string().trim().min(1).max(30000),
}).refine(row=>row.correctionMs<=row.totalMs, 'Korrekturzeit größer als Gesamtdauer.')
const measurements = z.strictObject({
  plan:z.literal(plan), model:label, hardware:label,
  pairs:z.array(z.strictObject({id:label,manual:run,assisted:run})).length(protocolCases.length),
})
const judgement = z.strictObject({complete:z.boolean(),critical:z.boolean()})
const review = z.strictObject({
  reviewer:label, fingerprint:z.string(),
  ratings:z.array(z.strictObject({id:label,manual:judgement,assisted:judgement})).length(protocolCases.length),
})
const matches=(list:{id:string}[])=>protocolCases.every((item,i)=>item.id===list[i]?.id)
function readStudy(input:unknown) {
  const result=measurements.parse(input)
  if (!matches(result.pairs)) throw new Error('Unvollständige oder vertauschte Fallpaare.')
  return result
}
export function emptyStudy() {
  const empty=()=>({totalMs:null,correctionMs:null,protocol:''})
  return {plan,model:'',hardware:'',pairs:protocolCases.map(({id})=>({id, manual:empty(),assisted:empty()}))}
}
export function emptyReview(input:unknown) {
  const empty=()=>({complete:null,critical:null})
  return {reviewer:'',fingerprint:fingerprint(readStudy(input)),
    ratings:protocolCases.map(({id})=>({id,manual:empty(),assisted:empty()}))}
}
export function evaluateProtocols(input:unknown,first:unknown,second:unknown) {
  const study=readStudy(input)
  const reviews=[review.parse(first),review.parse(second)]
  if (reviews[0].reviewer.toLowerCase()===reviews[1].reviewer.toLowerCase()) {
    throw new Error('Zwei unabhängige Prüfpersonen erforderlich.')
  }
  if (!reviews.every(r=>matches(r.ratings) && r.fingerprint===fingerprint(study))) {
    throw new Error('Die Prüfungen gehören nicht zum selben vollständigen Versuch.')
  }
  const median=(arm:typeof arms[number])=>{
    const values=study.pairs.map(row=>row[arm].totalMs).sort((a,b)=>a-b)
    const middle=values.length/2
    return (values[middle-1]+values[middle])/2
  }
  const manualMs=median('manual')
  const assistedMs=median('assisted')
  const issues=protocolCases.flatMap(({id},i)=>arms.flatMap(arm=>{
    const ratings=reviews.map(r=>r.ratings[i][arm])
    const critical=ratings.some(r=>r.critical)
    const complete=ratings.every(r=>r.complete)
    return critical || !complete?[{id,arm,critical,complete}]:[]
  }))
  const timeTarget=assistedMs*5<=manualMs*4
  return {
    pairs:study.pairs.length, manualMs, assistedMs, timeTarget, issues,
    recommendation:issues.some(r=>r.critical)?'Stopp':issues.length || !timeTarget?'Manuell fortsetzen':'Weitere Erprobung',
    approved:false,
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [command,...args]=process.argv.slice(2)
  const read=(index:number):unknown=>JSON.parse(readFileSync(args[index],'utf8'))
  try {
    let output:unknown
    if (command==='cases' && !args.length) output=protocolCases
    else if (command==='plan' && !args.length) output=emptyStudy()
    else if (command==='review' && args.length===1) output=emptyReview(read(0))
    else if (command==='compare' && args.length===3) output=evaluateProtocols(read(0),read(1),read(2))
    else throw new Error()
    console.log(JSON.stringify(output,null,2))
  } catch {
    // Don't echo user input, file contents or untrusted validation details.
    console.error('Eingaben, Fallpaare oder Prüfungen ungültig. Siehe docs/session-protocol.md.')
    process.exitCode=1
  }
}
