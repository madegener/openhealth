import assert from 'node:assert/strict'
import {test,type TestContext} from 'node:test'
import PDFDocument from 'pdfkit'
import {calculateInvoice,euro,type Invoice,type InvoiceInput,type Payment} from '../../shared/billing.js'
import {feeCatalog,privateVersion} from '../../shared/fees.js'
import {billingPdf} from './billing-pdf.js'

const input:InvoiceInput={
  issuer:'Praxis am Stadtpark',issuerAddress:'Musterweg 47\n10115 Berlin',taxId:'00/000/00000',
  recipient:'Frau Christina Übung',recipientAddress:'Beispielstraße 15\n10119 Berlin',
  terms:'Bankverbindung DE00',note:'Vielen Dank.',due:'2026-12-29',taxRate:19,
  items:[
    {scheme:'Privat',description:'Manuelle Therapie',code:'MT-30',date:'2026-12-01',
      quantity:2,minutes:30,amount:4500,version:privateVersion},
    {...feeCatalog.find(i=>i.code==='3' && i.scheme==='GOÄ')!,factor:310,date:'2026-12-06',
      requested:true,minutes:25,analog:'Besondere Fragestellung',reason:'Erhöhter Zeitaufwand.'},
  ],
}
const data={...input,...calculateInvoice(input),patientName:'Christina Übung',birthDate:'1988-12-15'}
const authorName='INTERNE ANGABE'
const original:Invoice={id:'original',number:'RE-2026-000042',date:'2026-12-12',data,
  paid:0,balance:data.total,status:'Offen',overdue:false,payments:[],authorName}
const payment:Payment={id:'faf9dab9-2ac0-4859-9052-2bc0f66e84d9',date:'2026-12-13',
  amount:2500,method:'Überweisung',kind:'Zahlung',reference:'Bankbeleg 1234',authorName}
const correction:Payment={...payment,id:'correct',kind:'Korrektur',date:'2026-12-14',
  amount:-2500,reason:'Falscher Betrag',reference:undefined,corrects:payment.id}
const refund:Payment={...payment,id:'refund',kind:'Erstattung',amount:-1000,reason:'Rückzahlung'}
const cancellation={id:'cancel',number:'ST-2026-000043',date:'2026-12-15',reason:'Fehler bei der Zuordnung'}
const reversed:Invoice={...original,cancellation,status:'Storniert',balance:0,payments:[correction,payment]}

// Observe the actual strings submitted for typesetting, still rendering the
// complete PDF. This avoids depending on a parser for subset-embedded fonts.
async function print(t:TestContext,invoice:Invoice,id:string) {
  const draw=t.mock.method(PDFDocument.prototype,'text')
  const pdf=await billingPdf(invoice,id)
  const lines:string[]=draw.mock.calls.map((c:{arguments:string[]})=>c.arguments[0])
  draw.mock.restore()
  assert.match(pdf.subarray(0,8).toString(),/^%PDF-/)
  assert.ok(pdf.includes(Buffer.from('%%EOF')))
  assert.ok(lines.includes('TESTDATEN'))
  assert.ok(!lines.join(' ').includes(authorName))
  return lines.join(' ')
}

test('Belege · Originale bleiben nach Storno, Korrektur und späterer Abfrage bytegleich',async()=>{
  assert.deepEqual(await billingPdf(original,original.id),await billingPdf(reversed,original.id))
  assert.deepEqual(await billingPdf({...original,payments:[payment]},payment.id),
    await billingPdf(reversed,payment.id))
  await assert.rejects(billingPdf(original,cancellation.id),/Unbekannter Beleg/)
})

test('Belege · vollständige Rechnung mit GOÄ-Angaben, Steuern, Fälligkeit und Rechnungstext',async t=>{
  const text=await print(t,reversed,original.id)
  for(const field of [original.number,'12.12.2026',input.taxId,input.recipient,input.issuer,'15.12.1988',
    'Manuelle Therapie','GOÄ 3','Besondere Fragestellung · entsprechend','Faktor 3,10',
    '150 Punkte','25 Min.','Auf Verlangen','Begründung: Erhöhter Zeitaufwand.',
    '19 %',euro(data.net),euro(data.tax),euro(data.total),'29.12.2026',input.terms,input.note!]) {
    assert.ok(text.includes(field),field)
  }
  assert.doesNotMatch(text,/Storno|Bezahlt|Saldo|Bankbeleg/)
})

test('Belege · Storno weist negative Summen und Rechnungsbezug ohne Zahlungsaufforderung aus',async t=>{
  const text=await print(t,reversed,cancellation.id)
  for (const field of [original.number,cancellation.number,cancellation.reason,
    euro(-data.net),euro(-data.tax),euro(-data.total)]) assert.ok(text.includes(field),field)
  assert.doesNotMatch(text,/Bankverbindung|29.12.2026|Vielen Dank/)
})

test('Belege · Buchungen enthalten nur ihren eigenen Betrag, Zahlungsweg und Bezug',async t=>{
  for (const p of [payment,correction,refund]) {
    const text=await print(t,p===refund?{...original,payments:[refund,payment]}:reversed,p.id)
    assert.ok(text.includes((p.amount>0?'+':'')+euro(p.amount)))
    for (const field of [original.number,p.id,p.method,p.reference,p.corrects,p.reason]) {
      if (field) assert.ok(text.includes(field),field)
    }
    assert.doesNotMatch(text,/Therapie|GOÄ|Bankverbindung|Storno|Saldo|15.12.1988/)
  }
})

test('Belege · lange Namen und 50 Positionen mit Steuerbefreiung und fortlaufenden Seiten',async t=>{
  const many={...input,issuer:'W'.repeat(150),recipientAddress:'X'.repeat(350),taxRate:0 as const,
    exemption:'Steuerbefreite Leistung',items:Array.from({length:50},(_,n)=>({
      ...input.items[0],code:'MT-'+(n+1),description:'W'.repeat(288)+' ENDE'+(n+1),
    }))}
  const sample={...original,data:{...data,...many,...calculateInvoice(many)}}
  const text=await print(t,sample,original.id)
  const pages=Array.from(text.matchAll(/Seite (\d+) von (\d+)/g))
  assert.ok(pages.length>2)
  assert.equal(text.match(/TESTDATEN/g)?.length,pages.length)
  pages.forEach(([,page,count],i)=>{
    assert.equal(Number(page),i+1)
    assert.equal(Number(count),pages.length)
  })
  assert.equal(text.match(/ENDE\d+/g)?.length,50)
  assert.match(text,/Steuerbefreite Leistung/)
})
