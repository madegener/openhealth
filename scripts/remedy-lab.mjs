// Separate offline receiver for the synthetic exercise. No network or database.
import {createHash} from 'node:crypto'
import {readFileSync,statSync,writeFileSync} from 'node:fs'
import {z} from 'zod'
import {schedule,coverageOptions,prescriptionOptions} from '../shared/remedies.ts'

const cents=z.int().min(0).max(10000000)
const envelope=z.strictObject({
  checksum:z.string().regex(/^[0-9a-f]{64}$/),
  body:z.strictObject({
    format:z.literal('openhealth-heilmittel-test/1'),synthetic:z.literal(true),version:z.int().positive(),
    ticket:z.uuid(),schedule:z.literal(schedule.id),rules:z.literal(schedule.rules),
    type:z.enum(prescriptionOptions),prescribed:z.iso.date(),coverage:z.enum(coverageOptions),
    calculation:z.strictObject({subtotal:cents,fixed:cents,copay:cents,payer:cents,
      lines:z.array(z.strictObject({day:z.iso.date(),code:z.string().regex(/^X\d{4}$/),amount:cents,share:cents})).min(1).max(60)}),
  }),
})
try {
  const [file,target,mode,...extra]=process.argv.slice(2)
  if(!file || !target || extra.length || !['pruefen','abweisen'].includes(mode)) {
    throw Error('node --import tsx scripts/remedy-lab.mjs ausgabe.json antwort.json pruefen|abweisen')
  }
  if(!statSync(file).isFile() || statSync(file).size>32768) throw Error()
  const data=JSON.parse(readFileSync(file,'utf8'))
  const {body,checksum}=envelope.parse(data)
  if(createHash('sha256').update(JSON.stringify(data.body)).digest('hex')!==checksum) throw Error()
  const c=body.calculation
  let amount=0
  const charged=body.coverage==='Pflichtig'
  let share=charged?1000:0
  if(c.fixed!==share) throw Error()
  let previous='',primary='',visit=false
  for(const line of c.lines) {
    const item=schedule.items.find(i=>i.code===line.code)
    const rate=item ?? schedule.visits.find(i=>i.code===line.code)
    if(!rate || line.day<schedule.from || line.day>schedule.through || line.day<body.prescribed ||
        rate.price!==line.amount || (charged?rate.part:0)!==line.share) throw Error()
    if(item) {
      if(line.day<=previous || (primary && primary!==item.code)) throw Error()
      primary=item.code
      previous=line.day
      visit=false
    } else {
      if(visit || previous!==line.day) throw Error()
      visit=true
    }
    amount+=line.amount
    share+=line.share
  }
  if(amount!==c.subtotal || share!==c.copay || c.payer!==amount-share) throw Error()
  const reject=mode==='abweisen'
  const response={format:'openhealth-heilmittel-antwort/1',synthetic:true,ticket:body.ticket,checksum,
    decision:reject?'Abgewiesen':'Angenommen',
    message:reject?'Simulierte Rückfrage zur Positionswahl. Bitte erneut prüfen.':'Technischer Abgleich im lokalen Test erfolgreich.'}
  writeFileSync(target,JSON.stringify(response,null,2)+'\n',{flag:'wx',mode:0o600})
  console.log('Nur Labor · '+response.decision)
} catch(e) {
  console.error(e.message?.startsWith('node --import')?e.message:'Test abgebrochen. Datei, Prüfsumme, Positionen, Beträge oder neues Ausgabeziel prüfen.')
  process.exitCode=1
}
