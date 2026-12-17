import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculateInvoice } from '../shared/billing'
import type { ModuleEntry } from '../shared/modules'
import { editLine, fromService, invoiceForm, serviceForm, type InvoiceForm } from './src/invoice-form'
import { moduleEntryForm } from './src/module-entry-form'

test('Modulformular behält feste Angaben und unterscheidet leere Felder von null',()=>{
  const {schema,defaultValues}=moduleEntryForm([
    {id:'root',label:'Titel',type:'text',required:true},
    {id:'units',label:'Menge',type:'number',min:0,max:10,required:false},
    {id:'notes',label:'Notiz',type:'textarea',required:false},
  ],{kind:'Erstziel'})
  const raw={...defaultValues,'field-root':'  Beispiel ','field-kind':'Folgeziel','field-notes':'   '}
  assert.deepEqual(schema.parse(raw),{kind:'Erstziel',root:'Beispiel'})
  assert.deepEqual(schema.parse({...raw,'field-units':'0'}),{kind:'Erstziel',root:'Beispiel',units:0})
  for (const units of ['-1','1.2','11','NaN']) {
    const result=schema.safeParse({...raw,'field-units':units})
    assert.deepEqual(result.error?.issues[0].path,['field-units'])
  }
})

test('Modulformular prüft optionale Antworten, Verweise, Auswahl und Datum',()=>{
  const {schema,defaultValues}=moduleEntryForm([
    {id:'when',label:'Datum',type:'date',required:false},
    {id:'time',label:'Zeit',type:'select',options:['Früh','Spät'],required:false},
    {id:'link',label:'Bezug',type:'reference',formId:'entry',required:false},
  ],{})
  assert.equal(schema.safeParse(defaultValues).success,false)
  const invalid={'field-when':'2026-02-29','field-time':'Mittag','field-link':'falsch'}
  assert.deepEqual(schema.safeParse(invalid).error?.issues.map(i=>i.path[0]),Object.keys(invalid))
  const link='9B75BF41-B3C4-4B10-935D-5822C9BC0322'
  assert.deepEqual(schema.parse({'field-link':link,'field-when':'2024-02-29'}),{link:link.toLowerCase(),when:'2024-02-29'})
})

const day='2025-01-03'
const service={date:day,quantity:2,scheme:'Sonstige',code:'P-1',amount:'23,50',notes:'Intern'}
test('Leistungserfassung übernimmt Cent exakt und erlaubt Nullbeträge nur zur Dokumentation',()=>{
  assert.deepEqual(serviceForm.parse(service),{...service,amount:2350})
  for (const amount of ['1.234,00','2,300','1e2','0','100000,01']) {
    assert.equal(serviceForm.safeParse({...service,amount}).success,false)
  }
  assert.equal(serviceForm.parse({...service,scheme:'EBM',amount:'0'}).amount,0)
  assert.equal(serviceForm.safeParse({...service,scheme:'GOÄ'}).success,false)
})

const invoice:InvoiceForm={
  issuer:'Praxis',issuerAddress:'Testweg 1',recipient:'Testperson',recipientAddress:'Testweg 2',
  taxId:'Test',due:day,terms:'Überweisung',taxRate:0,exemption:' Testgrund ',note:'  ',
  items:[{...editLine(),code:'A',description:'Test',amount:'12,34',date:day}],
}
test('Rechnungsentwurf entfernt ausgeblendete Felder und meldet Fehler an der Position',()=>{
  const schema=invoiceForm(day,[])
  const parsed=schema.parse(invoice)
  assert.equal(parsed.exemption,'Testgrund')
  assert.ok(!('note' in parsed))
  const taxed=schema.parse({...invoice,taxRate:19})
  assert.ok(!('exemption' in taxed))
  assert.equal(calculateInvoice(taxed).total,1468)
  for (const change of [{due:'2025-01-02'},{exemption:' '},{items:[]},{issuer:' '}]) {
    assert.equal(schema.safeParse({...invoice,...change}).success,false)
  }
  for (const change of [{amount:'2,234'},{date:'2025-01-04'},{quantity:'0'}]) {
    const result=schema.safeParse({...invoice,items:[...invoice.items,{...invoice.items[0],...change}]})
    assert.deepEqual(result.error?.issues[0].path,['items',1])
  }
})

test('Rechnungsentwurf prüft Leistungsbezug und übernimmt keine internen Notizen',()=>{
  const entry:ModuleEntry={
    id:'9b75bf41-b3c4-4b10-935d-5822c9bc0322',formId:'service',moduleId:'billing',patientId:'test',
    authorId:'test',authorName:'Test',createdAt:day,values:serviceForm.parse(service),
  }
  const item={...fromService(entry),description:'Probe'}
  const draft={...invoice,items:[item]}
  assert.equal(invoiceForm(day,[]).safeParse(draft).success,false)
  const schema=invoiceForm(day,[entry])
  const saved=schema.parse(draft)
  assert.equal(saved.items[0].serviceId,entry.id)
  assert.equal(calculateInvoice(saved).total,4700)
  assert.doesNotMatch(JSON.stringify(saved),/Intern|originAmount/)
  assert.equal(schema.safeParse({...draft,items:[{...item,amount:'23,51'}]}).success,false)
})
