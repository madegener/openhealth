// SPDX-License-Identifier: AGPL-3.0-only
// Only public keys and signed synthetic examples leave this process.
import {createHash,generateKeyPairSync,sign} from 'node:crypto'
import {issuedSchema,type Issued} from '../shared/portfolio-format.js'

function practice(source:string,author:string) {
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
  const key=publicKey.export({type:'spki',format:'der'})
  const fingerprint=createHash('sha256').update(key).digest('hex')
  return {source,fingerprint,issue(n:number,kind:Issued['kind'],day:string,title:string,body:string,extras:Partial<Issued>={}){
    const id='68601096-48de-4e8d-92ff-'+String(n).padStart(12,'0')
    const item=issuedSchema.parse({
      format:'openhealth-copy-v1',synthetic:true,id,series:id,kind,version:1,
      source,author,subject:{name:'Maja Testfall',birthDate:'1996-06-05'},title,
      body,eventDate:day,createdAt:day+'T12:15:00Z',...extras,
    })
    const data=Buffer.from(JSON.stringify(item))
    const signed={key:key.toString('base64'),data:data.toString('base64'),
      signature:sign('sha256',data,privateKey).toString('base64')}
    return {item,fingerprint,signed}
  }}
}
export function portfolioExample(){
  const nord=practice('Physiotherapie Nord','Lea Winter')
  const sued=practice('Praxis Süd','Tim Sommer')
  const appointment=nord.issue(1,'appointment','2026-11-24','Abschlusstermin','Dienstag, 24. November 2026 um 10 Uhr. Letzter Termin der Serie.')
  const old=nord.issue(2,'plan','2026-11-17','Übungsplan','Bewegungsfolge aus der ersten Einheit. Übungskarte A verwenden.')
  const report=nord.issue(3,'report','2026-11-24','Abschlussbericht','Die Serie ist mit sechs Einheiten abgeschlossen.\nLetzter Termin laut Bericht am 23.11.2026.')
  const other=sued.issue(4,'report','2026-11-20','Abschlussbericht','Interner Vergleich Süd. Dieser Bericht bleibt bei Maja.',{eventDate:null})
  const plan=nord.issue(5,'plan','2026-11-25','Übungsplan','Die vereinbarte Bewegungsfolge auf Übungskarte B nachlesen.\nDie Rückfragen beim nächsten Termin mitbringen.',
    {version:2,series:old.item.series,reason:'Nach dem Abschlusstermin wurde die Übungskarte für zu Hause ausgetauscht.'})
  const correction=nord.issue(6,'correction','2026-12-01','Berichtigung des Abschlussberichts',
    'Der letzte Termin fand am 24.11.2026 statt. Der Bericht vom 24.11. bleibt mit dieser Ergänzung erhalten.',
    {version:report.item.version,series:report.item.series,corrects:report.item.id,reason:'Termindatum anhand des Kalenders berichtigt.'})
  return {appointment,old,report,other,plan,correction}
}
