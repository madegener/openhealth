import {createRequire} from 'node:module'
import PDFDocument from 'pdfkit'
import {euro,type Invoice} from '../../shared/billing.js'
import {factorText,type FeeLine} from '../../shared/fees.js'

const resolve=createRequire(import.meta.url).resolve
const regular=resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf')
const bold=resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf')
const ink='#152C40', muted='#465F70', teal='#046B66', pale='#E7F5F2', border='#D8E3E7'
const day=(date:string)=>date.split('-').reverse().join('.')
const signed=(amount:number)=>(amount>0?'+':'')+euro(amount)
const titles={Zahlung:'Zahlungsbeleg',Erstattung:'Erstattungsbeleg',Korrektur:'Korrekturbeleg'}

// Only the selected, immutable booking and its original invoice are printed.
// Never use today's balance, later corrections or live master data here.
export async function billingPdf(invoice:Invoice,id:string):Promise<Buffer> {
  const {data}=invoice
  const payment=invoice.payments.find(p=>p.id===id)
  const cancel=invoice.cancellation?.id===id ? invoice.cancellation : undefined
  if (!payment && !cancel && invoice.id!==id) throw new Error('Unbekannter Beleg.')
  const title=payment ? titles[payment.kind] : cancel ? 'Stornorechnung' : 'Rechnung'
  const date=payment?.date ?? cancel?.date ?? invoice.date
  const number=cancel?.number ?? invoice.number
  const issue=new Date(date+'T00:00:00.000Z')
  const doc=new PDFDocument({size:'A4',margin:0,bufferPages:true,autoFirstPage:false,lang:'de-DE',
    info:{Title:title+' · '+number,Creator:'OpenHealth',CreationDate:issue,ModDate:issue}})
  const chunks:Buffer[]=[]
  const result=new Promise<Buffer>((resolve,reject)=>{
    doc.on('data',chunk=>chunks.push(chunk))
    doc.on('error',reject)
    doc.on('end',()=>resolve(Buffer.concat(chunks)))
  })
  doc.registerFont('normal',regular).registerFont('bold',bold)

  const left=42,right=553,width=right-left,bottom=775
  let y=0
  function pen(size:number,strong=false) {
    return doc.font(strong?'bold':'normal').fontSize(size)
  }
  function text(value:string,x:number,top:number,size=10,color=ink,strong=false,end=false) {
    const font=pen(size,strong)
    font.fillColor(color).text(value,end?x-font.widthOfString(value):x,top,{lineBreak:false})
  }
  function rule(top:number) {
    doc.rect(left,top,width,0.7).fill(border)
  }
  function page() {
    doc.addPage()
    doc.rect(left,35,3,11).fill(teal)
    text('PRIVATABRECHNUNG',left+10,35,9,teal,true)
    doc.roundedRect(right-80,30,80,21,4).fill('#FFF0D6')
    text('TESTDATEN',right-69,35,9,'#864111',true)
    text(title,left,60,23,ink,true)
    text((payment?'Rechnung ':'')+number,right,61,12,ink,true,true)
    text('Belegdatum '+day(date),right,79,9,muted,false,true)
    rule(103)
    y=119
  }
  function space(height:number) {
    if (y+height>bottom) page()
  }

  // Explicit line boxes let rows, addresses and free text continue across
  // pages without moving a currency column or losing long unbroken words.
  function wrap(value:string,max:number,size:number,strong=false) {
    const font=pen(size,strong)
    const lines:string[]=[]
    for (const paragraph of value.trim().split(/(?:\r?\n\s*)+/)) {
      let line=''
      for (const word of paragraph.split(/\s+/)) {
        const next=line ? line+' '+word : word
        if (font.widthOfString(next)<=max) {line=next; continue}
        if (line) lines.push(line)
        line=''
        for (const c of word) {
          if (font.widthOfString(line+c)>max) {lines.push(line); line=''}
          line+=c
        }
      }
      if (line) lines.push(line)
    }
    return lines
  }
  function section(label:string,value:string) {
    const lines=wrap(value,width,10)
    space(Math.min(180,lines.length*15+30))
    text(label,left,y,9,teal,true)
    y+=16
    for (const s of lines) {
      space(15)
      text(s,left,y)
      y+=15
    }
    y+=14
  }
  function address(name:string,address:string) {
    return [...wrap(name,238,10,true).map(s=>({s,strong:true})),
      ...wrap(address,238,10).map(s=>({s,strong:false}))]
  }

  page()
  const to=address(data.recipient,data.recipientAddress)
  const from=address(data.issuer,data.issuerAddress+'\nSteuer-Nr. / USt-IdNr. '+data.taxId)
  for(let i=0;i<Math.max(to.length,from.length);i++) {
    if (!i || y+15>bottom) {
      space(32)
      if (to[i]) text('Rechnungsempfänger',left,y,9,teal,true)
      if (from[i]) text('Rechnungssteller',left+268,y,9,teal,true)
      y+=17
    }
    if (to[i]) text(to[i].s,left,y,10,ink,to[i].strong)
    if (from[i]) text(from[i].s,left+268,y,10,ink,from[i].strong)
    y+=15
  }
  y+=16
  const reference=invoice.number+' vom '+day(invoice.date)
  if (payment || cancel) section('Bezug zur Rechnung',reference)
  if (payment) {
    section('Buchungsnummer',payment.id)
    if (payment.corrects) section('Gegenbuchung zur Buchungsnummer',payment.corrects)
    if (payment.reference) section('Referenz',payment.reference)
    if (payment.reason) section('Begründung',payment.reason)
    space(64)
    text('Zahlungsart',left,y,10,muted)
    text(payment.method,right,y,10,ink,true,true)
    y+=22
    total('Buchungsbetrag',signed(payment.amount))
  } else {
    section('Behandelte Person',data.patientName+', geb. '+day(data.birthDate))
    if (cancel) section('Grund der vollständigen Stornierung',cancel.reason)
    data.items.forEach(position)
    y+=12
    space(82)
    amount('Nettobetrag',data.net)
    amount('Umsatzsteuer ('+data.taxRate+' %)',data.tax)
    total(cancel?'Stornobetrag':'Rechnungsbetrag',euro(cancel?-data.total:data.total))
    if (data.exemption) section('Grund der Steuerbefreiung',data.exemption)
    if (!cancel) {
      section('Zahlung bis '+day(data.due),data.terms)
      if (data.note) section('Hinweis zur Rechnung',data.note)
    }
  }

  function total(label:string,value:string) {
    doc.roundedRect(left,y,width,34,4).fill(pale)
    text(label,left+10,y+9,12,teal,true)
    text(value,right-10,y+9,12,teal,true,true)
    y+=52
  }
  function amount(label:string,cents:number) {
    text(label,left+10,y,10,muted)
    text(euro(cancel && cents?-cents:cents),right-10,y,10,ink,false,true)
    y+=19
  }
  function tableHead() {
    doc.rect(left,y,width,24).fill(ink)
    text('Datum',left+8,y+7,8,'white',true)
    text('Leistung',left+80,y+7,8,'white',true)
    text('Anzahl',right-174,y+7,8,'white',true,true)
    text('Einzelpreis',right-92,y+7,8,'white',true,true)
    text('Netto',right-10,y+7,8,'white',true,true)
    y+=24
  }
  function position(item:FeeLine,index:number) {
    const features=[item.section && 'Abschnitt '+item.section,
      item.points && item.points+' Punkte',item.factor && 'Faktor '+factorText(item.factor),
      item.minutes && item.minutes+' Min.',item.requested && 'Auf Verlangen'].filter(Boolean)
    const details=[
      ...wrap(item.scheme+' '+item.code,236,9,true).map(s=>({s,label:true})),
      ...wrap((item.analog?item.analog+' · entsprechend ':'')+item.description,width-90,9).map(s=>({s,label:false})),
    ]
    const notes=[features.join(' · '),item.reason && 'Begründung: '+item.reason,item.version]
      .flatMap(value=>value ? wrap(value,width-90,8.5) : [])
    const height=16+details.length*13+notes.length*12
    if (y+Math.min(height,630)+(index?0:24)>bottom) {page();tableHead()}
    else if (!index) tableHead()
    y+=8
    text(day(item.date),left+8,y,9)
    text('Pos. '+(index+1),left+8,y+14,8,muted)
    text(String(item.quantity),right-174,y,9,ink,false,true)
    text(euro(cancel?-item.amount:item.amount),right-92,y,9,ink,false,true)
    text(euro(cancel?-item.total:item.total),right-10,y,9,ink,true,true)
    function continueRow() {
      if (y+14>bottom) {
        page()
        tableHead()
        y+=8
        text('Pos. '+(index+1),left+8,y,8,muted)
      }
    }
    for (const line of details) {
      continueRow()
      text(line.s,left+80,y,9,ink,line.label)
      y+=13
    }
    for (const line of notes) {
      continueRow()
      text(line,left+80,y,8.5,muted)
      y+=12
    }
    y+=8
    rule(y)
  }

  const {count}=doc.bufferedPageRange()
  for(let n=0;n<count;n++) {
    doc.switchToPage(n)
    rule(789)
    text('OpenHealth   /   '+title+'   /   '+(payment?.id ?? number),left,800,8,muted)
    text('Seite '+(n+1)+' von '+count,right,800,8,muted,true,true)
  }
  doc.end()
  return result
}
