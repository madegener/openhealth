import {existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {measurement} from '../shared/devices.js'
import {prepareExchange,readJson} from '../shared/exchange-lab.js'

function read(file:string) {
  const stat=lstatSync(file)
  if(!stat.isFile() || stat.size>1024*1024) throw new Error()
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(file))
}

function run() {
  const [action,file,folder,...rest]=process.argv.slice(2)
  if(action==='--device' && file && !folder) {
    const m=measurement.parse(readJson(read(file)))
    console.log(m.model+' · Adapter '+m.adapter+' · Fassung '+m.version+' · synthetische Messung gültig')
    return
  }
  if(!['--prepare','--check'].includes(action) || !file || !folder || rest.length) {
    console.error('Aufruf  node --import tsx scripts/exchange-lab.ts --prepare|--check quelle.json zielordner')
    process.exitCode=2
    return
  }
  const {candidate,report}=prepareExchange(read(file))
  const review=join(folder,'pruefliste.json')
  const target=join(folder,'import.json')
  const encode=(value:unknown)=>JSON.stringify(value,null,2)+'\n'
  if(action==='--prepare') {
    // Refuse existing directories, even if a previous run had no findings.
    mkdirSync(folder,{mode:0o700})
    const write=(path:string,data:unknown)=>writeFileSync(path,encode(data),{flag:'wx',mode:0o600})
    write(review,report)
    if(candidate) write(target,candidate)
  } else {
    if(!lstatSync(folder).isDirectory() || read(review)!==encode(report) ||
       (candidate ? read(target)!==encode(candidate) : existsSync(target))) throw new Error()
    console.log('Prüfliste und Ausgabe stimmen mit der erneuten Verarbeitung überein.')
  }
  const count=(status:string)=>report.items.filter(i=>i.status===status).length
  console.log(count('ready')+' zur Prüfung · '+count('duplicate')+' Wiederholungen · '+count('review')+' ungeklärt')
  console.log(candidate?'Nur Testdaten. Vor dem Import Prüfliste und Quelle abgleichen.':'Keine Datei für den Import erzeugt.')
}

try {run()} catch {
  console.error('Abbruch. Eingabedatei, Format, Ausgabe und Zielordner prüfen. Beim Erzeugen muss das Ziel neu sein.')
  process.exitCode=1
}
