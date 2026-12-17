// Anforderungskatalog Heilmittel 2.7. One test per mandatory ID, in document order.
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import PDFDocument from 'pdfkit'
import {hmvCommand,historyPartition,ledger,loadProfile,readVerified} from './hmv.js'
import {testPrint} from './hmv-print.js'
import {areas,changeGroup,diagnosisText,emptyLine as line,frequencyText,fresh,orderSchema,repeat,symptomText,
  type Catalog,type Issue,type Order,type RecordState} from '../../shared/hmv/model.js'
import {approvalStatus,carrierStatus,personalRows,proofValid,validOn} from '../../shared/hmv/coverage.js'
import {correct,diagnosisMatches,evaluate,findCases,ageFits,blankPossible} from '../../shared/hmv/rules.js'
import {fromDefaults,preferences} from '../../shared/hmv/preferences.js'
import {columns,filters,select,totals,csv,type Selection} from '../../shared/hmv/statistics.js'

const dir=process.env.HMV_DATA_DIR||'tmp/hmv'
const january='2027-01-01'
if(!existsSync(dir+'/catalog.json')) {
  test('HMV · fehlende lokale Daten verhindern die Katalognutzung',()=>{
    assert.throws(()=>loadProfile(dir,'prf'),/fehlen/)
  })
} else {
  const d=loadProfile(dir,'prf')
  const regular=existsSync(dir+'/vergleich-2027-01-01.json')?loadProfile(dir,january):undefined
  const date='2026-12-16'
  const card=d.cards[0]
  const person={id:'p',first:card.Vorname,last:card.Nachname,birth:card.birth,proof:date,card,
    region:'39',lanr:'838382202',bsnr:'391234511'}
  const state:RecordState={person,approvals:[],history:[],version:'1',revision:'0'.repeat(64)}
  const approval={id:'a',carrier:'108310400',group:'EX',codes:['S82.21'],until:'',remedies:['KG'],note:'Vermerk'}
  const approved={...state,approvals:[approval]}
  const group=(id:string,data:Catalog=d)=>data.groups.find(g=>g.id===id)!
  const ex=group('EX')
  const combination=line(ex.combo[0].name,6)
  const heat=line('Wärmetherapie mittels heiße Rolle',6)
  const order=(patch:Partial<Order>={}):Order=>({...changeGroup(fresh(date),ex),codes:['S82.21',''],
    diagnosis:d.icd['S82.21'],symptoms:['a'],visit:false,primary:[line('KG',6)],...patch})
  const check=(patch:Partial<Order>={},s=state,data:Catalog=d)=>evaluate(order(patch),data,s)
  const issue=(patch:Partial<Order>={},id='test'):Issue=>({...check(patch).receipt,id,author:'Ärztin',authorId:'user'})
  const saved=(id:string,event:object)=>({id,values:{data:JSON.stringify(event)},authorName:'Ärztin',authorId:'user',
    patientId:'p',moduleId:'hmv',formId:'prescription',createdAt:date})
  const ref=(file:string)=>assert.equal(readVerified(dir,file,d.hashes[file]).subarray(0,5).toString(),'%PDF-')
  async function printed(t:TestContext,item:Issue,overlay=true) {
    const draw=t.mock.method(PDFDocument.prototype,'text')
    try {
      const pdf=await testPrint(item,overlay)
      assert.ok(pdf.includes(Buffer.from('%%EOF')))
      return draw.mock.calls.map((c:{arguments:unknown[]})=>c.arguments) as [string,number,number][]
    } finally {draw.mock.restore()}
  }

  test('P1-03 · Werkseinstellung und genau drei medizinische Vorgaben',()=>{
    assert.deepEqual(fromDefaults(date,preferences(null,d).prefs),fresh(date))
    const p=preferences(JSON.stringify({area:2,visit:false,report:true,urgent:true,goal:'x',codes:['A','B']}),d)
    assert.deepEqual(fromDefaults(date,p.prefs),{...fresh(date),area:2,visit:false,report:true})
    assert.equal(preferences('{',d).prefs.area,-1)
  })
  test('P1-04 · individuelle Preise und Angaben überstehen den Tarifwechsel',()=>{
    const raw=JSON.stringify({area:4,report:true,visit:true,rates:{X0501:3500,X9999:10},prices:false,tariff:'alt'})
    const {prefs,ask}=preferences(raw,d)
    assert.ok(ask)
    assert.deepEqual(prefs.rates,{X0501:3500})
    assert.deepEqual([prefs.area,prefs.visit,prefs.report,prefs.prices],[4,true,true,false])
    assert.equal(preferences(JSON.stringify(prefs),d).ask,false)
    assert.deepEqual(preferences(null,d).prefs.rates,{})
  })
  test('P1-05 · keine eingebetteten Werbeflächen oder externen Ressourcen im Modul',()=>{
    const root='web/src/hmv/'
    const files=readdirSync(root).filter(f=>/\.(css|tsx?)$/.test(f))
    assert.ok(files.includes('Editor.tsx'))
    for(const f of files) assert.doesNotMatch(readFileSync(root+f,'utf8'),/<(?:iframe|embed|object|script)\b|https?:\/\/|data-ad\b/i)
  })
  test('P2-01 · SDHM, Integrität, Profil und Stichtag',()=>{
    assert.match(d.versions.SDHM,/^2\.03 /)
    assert.equal(d.groups.length,40)
    assert.throws(()=>readVerified(dir,'catalog.json','0'.repeat(64)),/beschädigt/)
    assert.throws(()=>loadProfile(dir,'2026-12-31'),/Kein freigegebener/)
    const dated=regular??{...d,validFrom:january,validUntil:'2027-01-31'}
    assert.deepEqual(['2026-12-31',january,'2027-01-31','2027-02-01'].map(day=>validOn(dated,day)),[false,true,true,false])
  })
  test('P2-03 · lokale Heilmittel-Richtlinien mit Anlagen in beiden Fassungen',()=>{
    ref('heilmittel-2025.pdf')
    ref('heilmittel-2027.pdf')
    assert.notEqual(d.hashes['heilmittel-2025.pdf'],d.hashes['heilmittel-2027.pdf'])
  })
  test('P2-04 · vollständiger Prüfbestand und Ablehnung unbekannter Codes',()=>{
    assert.match(d.versions.SDICD,/^2\.3 .*2017-03-31/)
    assert.equal(Object.keys(d.icd).length,15931)
    for(const code of Object.keys(d.icd)) assert.ok(orderSchema.shape.codes.safeParse([code,'']).success&&d.icd[code])
    assert.ok(check({codes:['X-UNBEKANNT','']}).blocked)
    if(regular) assert.ok(Object.keys(regular.icd).some(c=>!Object.hasOwn(d.icd,c)))
  })
  test('P2-06 · SDHMA mit Version, regionalen und nationalen Einträgen',()=>{
    assert.match(d.versions.SDHMA,/^1\.30 /)
    assert.equal(d.needs.length,1633)
    assert.ok(d.needs.some(n=>n.region&&n.second&&n.kind==='BVB'))
    assert.ok(d.needs.some(n=>!n.region&&n.kind==='LHM'))
    if(regular) {
      assert.notEqual(regular.versions.SDHMA,d.versions.SDHMA)
      assert.ok(check({},state,regular).blocked)
      assert.equal(check({date:january},state,regular).blocked,false)
    }
  })
  test('P2-08 · Originalanhang der Rahmenvorgaben und Diagnoseliste',()=>{
    ref('rahmen.pdf')
    ref('diagnosen.pdf')
    assert.throws(()=>readVerified(dir,'rahmen.pdf',d.hashes['diagnosen.pdf']),/beschädigt/)
  })
  test('P2-02 · Blankodatei, getrennte Versionen und Wirkung der Indikationen',()=>{
    assert.match(d.versions.SDHMBV,/^1\.0 .*2020-10-01/)
    assert.equal(d.blank.length,7)
    const o=order({group:'SB1',date:january})
    assert.equal(blankPossible(d,o,person.birth),false)
    if(regular) {
      assert.equal(regular.blank.length,117)
      assert.ok(blankPossible(regular,o,person.birth))
    }
  })
  test('P3-01 · Kassenfusion, tatsächlicher Wechsel, Auflösung und Frist',()=>{
    const status=(ik:string)=>carrierStatus(d.carriers,ik,date,person.region)
    assert.equal(status('108416214').key,'71101')
    assert.equal(status('108416214').key,status('108310400').key)
    assert.equal(approvalStatus(approval,person,date,d),'')
    assert.equal(approvalStatus({...approval,until:date},person,date,d),'abgelaufen')
    assert.equal(approvalStatus({...approval,carrier:'109723913'},person,date,d),'Kasse gewechselt')
    assert.ok(status('101389294').fatal)
    assert.match(status('101377508').reason!,/ungültig/)
    assert.ok(carrierStatus(d.carriers,approval.carrier,date,'39','99').fatal)
  })
  test('P3-02 · unveränderliche Dokumentation und getrennte Verläufe',()=>{
    const receipt=check({memo:'Intern',report:true,goal:'Mobilität',urgent:true,extra:heat},
      {...state,approvals:[{...approval,remedies:[]}]}).receipt
    const entries=[saved('2',{action:'prepare',partition:'gkv',order:order()}),
      saved('1',{action:'issue',receipt}),saved('0',{action:'proof',date})]
    const before=ledger(entries,'prf')
    assert.deepEqual(before.history[0],{...receipt,id:'1',author:'Ärztin',authorId:'user'})
    assert.equal(before.history[0].approval?.note,'Vermerk')
    assert.equal(before.draft,undefined)
    assert.equal(before.proof,date)
    assert.deepEqual(ledger(entries,'gkv').history,[])
    assert.equal(ledger(entries,'gkv').proof,undefined)
    assert.deepEqual(ledger(entries,'gkv').draft,order())
    const comparison=historyPartition('2027-01-01')
    const mixed=[
      saved('5',{action:'cancel',partition:comparison,target:'3',date}),
      saved('4',{action:'issue',partition:comparison,receipt}),
      saved('3',{action:'issue',partition:'gkv',receipt}),
      ...entries]
    for(const [profile,id] of [['prf','1'],['auto','3'],['2027-01-01','4']]) {
      const {history,proof}=ledger(mixed,historyPartition(profile))
      assert.deepEqual(history.map(item=>item.id),[id])
      assert.equal(history[0].canceled,undefined)
      assert.equal(proof,profile==='prf'?date:undefined)
    }
    assert.throws(()=>historyPartition('invalid'),/Unbekanntes Heilmittelprofil/)
  })
  test('P3-03 · vollständiges Storno löscht weder Datum noch Historie',()=>{
    const {history}=ledger([saved('2',{action:'cancel',target:'1',date}),saved('1',{action:'issue',receipt:check().receipt})],'prf')
    assert.equal(history[0].canceled,date)
    assert.equal(history[0].qty,6)
    assert.deepEqual(select(history,{}),[])
    assert.deepEqual(findCases(order(),{...state,history}),[])
  })
  test('P3-10 · fünf Bereiche und eindeutige Ableitung aus allen Gruppen',()=>{
    assert.equal(areas.length,5)
    assert.deepEqual([...new Set(d.groups.map(g=>changeGroup(fresh(date),g).area))],[0,1,2,3,4])
    assert.ok(check({area:1}).blocked)
    assert.ok(!orderSchema.safeParse(order({area:5})).success)
    if(regular) for(const g of regular.groups) assert.equal(changeGroup(fresh(january),g).area,g.area)
  })
  test('P3-04 · Übernahme prüft neu, Altbeleg nur vor Oktober 2020',()=>{
    const o=order({blank:false,prices:{X0501:3},primary:[line('KG',7)]})
    assert.ok(!evaluate(o,d,approved).blocked)
    const next=repeat(o,january,{})
    assert.deepEqual([next.date,next.prices,next.blank],[january,{},null])
    assert.ok(evaluate(next,d,state).blocked)
    const legacy={date:'2020-09-30',source:'Altsystem',content:'Historie'}
    const cmd={action:'legacy',legacy,revision:state.revision}
    assert.ok(hmvCommand.safeParse(cmd).success)
    assert.ok(!hmvCommand.safeParse({...cmd,legacy:{...legacy,date:'2020-10-01'}}).success)
    const records=ledger([saved('1',cmd)],'prf')
    assert.deepEqual(records.legacy,[legacy])
    assert.deepEqual(records.history,[])
  })
  test('P3-06 · Zweitcode auch rückwärts, Präfix und Suchbegriff',()=>{
    assert.ok(diagnosisMatches(d,'','M47.93').includes('G55.2'))
    assert.ok(diagnosisMatches(d,'M47.9','G55.2').includes('M47.93'))
    assert.equal(diagnosisMatches(d,'s82.21','')[0],'S82.21')
    assert.ok(diagnosisMatches(d,'Tibiaschaft','').length)
    const pair={...d,icd:{'Z11':'a','Z12.1':'b'},needs:[{...d.needs[0],first:'M47.-',second:'Z12-',kind:'BVB' as const}]}
    assert.equal(diagnosisMatches(pair,'Z','M47.93')[0],'Z12.1')
    assert.ok(check({codes:['G55.2','M47.93']}).messages.some(m=>m.rule==='P3-06'&&m.level==='info'))
  })
  test('P3-12 · zwei editierbare ICD-Texte mit Trennzeichen im Druck',async t=>{
    const codes:Order['codes']=['M47.93','G55.2']
    const diagnosis=diagnosisText(codes,d)+'; Befund'
    assert.equal(diagnosis,d.icd[codes[0]]+'; '+d.icd[codes[1]]+'; Befund')
    assert.ok((await printed(t,issue({codes,diagnosis}))).some(([s])=>s===diagnosis))
  })

  test('P3-07 · UI1 und UI2 verlangen L60.0 und zeigen den Zehennagelhinweis',()=>{
    for(const id of ['UI1','UI2']) {
      const data=regular??{...d,groups:[{...group('DF'),id,codes:['L60.0']}]}
      const o={...changeGroup(order({date:january}),group(id,data))}
      const invalid=evaluate(o,data,state)
      assert.ok(invalid.messages.some(m=>m.rule==='P3-07'&&m.level==='block'))
      const valid=evaluate({...o,codes:['L60.0','']},data,state)
      assert.ok(!valid.blocked)
      assert.ok(valid.messages.some(m=>m.level==='info'&&m.text.includes('pro Zehennagel')))
    }
  })
  test('P3-08 · Katalogtexte ergänzen und individuelle Symptome absichern',()=>{
    assert.equal(symptomText(order({description:ex.symptoms.a+'; Befund'}),ex,['a','b']),
      ex.symptoms.a+'; Befund; '+ex.symptoms.b)
    assert.equal(symptomText(order({description:ex.symptoms.a}),ex,['i']),'')
    assert.ok(check({symptoms:['i']}).blocked)
    assert.ok(!check({symptoms:['i'],description:'Eigene Symptomatik'}).blocked)
    assert.ok(check({symptoms:['a','i'],description:'Text'}).blocked)
    assert.ok(check({symptoms:['c']}).blocked)
    assert.ok(!check({symptoms:[]}).blocked)
  })
  test('P3-09 · zwei Folgefälle, Abstand zur letzten, ursprüngliche Dreisteller und Blankowechsel',()=>{
    const initial=issue({date:'2026-01-31',codes:['S82.21','M47.93']},'first')
    const a=issue({date:'2026-07-31',codes:['S82.22','']},'a')
    const b=issue({date:'2026-06-30',codes:['M47.0-','']},'b')
    const s={...state,history:[a,b,initial]}
    const both=order({codes:['M47.0-','S82.21']})
    assert.deepEqual(findCases(both,s).map(c=>c.items.map(i=>i.id)),[['first','a'],['first','b']])
    assert.equal(findCases({...both,date:'2026-12-31'},s).length,1)
    assert.equal(findCases({...both,blank:true},s).length,0)
    assert.equal(findCases({...both,group:'WS'},s).length,0)
    assert.equal(findCases(both,{...s,person:{...person,lanr:'other'}}).length,0)
    const next=issue({date:'2026-11-02',codes:['S82.21','G55.2']})
    assert.equal(findCases(order({codes:['G55.2','']}),{...s,history:[next,a]}).length,0)
  })
  test('P3-16 · Blanko durch Gruppe, Einzelcode, Codepaar und Altersgrenze',()=>{
    const o=order({group:'RE2',codes:['F98.5','']})
    for(const [birth,ok] of [['2008-12-17',true],['2008-12-16',false],['2008-12-00',false]] as const)
      assert.equal(blankPossible(d,o,birth),ok)
    assert.ok(blankPossible(d,order({group:'DF'}),person.birth))
    assert.ok(blankPossible(d,order({codes:['E10.74','']}),person.birth))
    const both=changeGroup(order({codes:['Z98.8','M54.0-']}),group('WS'))
    assert.ok(evaluate(both,d,state).blocked)
    assert.ok(evaluate({...both,blank:true},d,state).blocked)
    assert.ok(!evaluate({...both,blank:true,frequency:null},d,state).blocked)
    assert.ok(check({blank:true,primary:[],frequency:null}).blocked)
  })
  test('P3-19 · Mittel der falschen Gruppe und Mischformen ausschließen',()=>{
    assert.ok(check({primary:[line('Nagelbearbeitung',1)]}).blocked)
    assert.ok(check({combo:combination}).blocked)
    assert.ok(check({primary:[],combo:combination,extra:heat}).blocked)
    assert.ok(check({parts:['KG','MT','KMT']}).blocked)
    assert.ok(!check({primary:[],combo:combination}).blocked)
  })
  test('P3-21 · Alter, Symptom, erforderlicher ICD, Mehrfachwahl und Zeilengrenze',async()=>{
    const zn=changeGroup(order(),group('ZN'))
    const offers=(birth:string)=>evaluate(zn,d,{...state,person:{...person,birth}}).primary.some(m=>m.name==='KG-ZNS')
    assert.ok(!offers('2008-12-17')&&offers('2008-12-16')&&offers('2008-12-00'))
    assert.equal(ageFits('2009-00-00',date,{min:18,max:null},true),false)
    const df=evaluate({...changeGroup(order(),group('DF')),symptoms:['b']},d,state)
    assert.deepEqual(df.primary.map(m=>m.name),['Nagelbearbeitung'])
    assert.equal(df.maxLines,1)
    for(const id of ['SAS','CF']) assert.equal(evaluate(changeGroup(order(),group(id)),d,state).maxLines,1)
    assert.ok(!check({primary:['KG','MT','KMT'].map(n=>line(n,2))}).blocked)
    assert.ok(!orderSchema.safeParse(order({primary:Array(4).fill(line('KG',1))})).success)
    if(regular) {
      const ly={...changeGroup(order({date:january}),group('LY',regular)),primary:[line('MLD',1)]}
      const denied=evaluate(ly,regular,state)
      assert.ok(denied.missingCodes.some(m=>m.name==='MLD'))
      assert.ok(denied.messages.some(m=>m.rule==='P3-21'&&m.text.includes('I89.00')))
      assert.ok(!evaluate({...ly,codes:['I89.00','']},regular,state).blocked)
    }
    await assert.rejects(testPrint(issue({primary:[{...line('KG',1),note:'W'.repeat(120)}]})),/Text zu lang/)
  })
  test('P3-22 · genau eine Ergänzung je zulässiger Verordnung',()=>{
    const r=check({extra:heat})
    assert.ok(!r.blocked&&r.receipt.lines[1].extra)
    assert.ok(check({extra:line('MT',2)}).blocked)
    assert.ok(!orderSchema.safeParse({...order(),extra:[heat,heat]}).success)
    const ergo=changeGroup(order(),group('SB1'))
    const g=group('SB1')
    assert.ok(!evaluate({...ergo,primary:[line(g.primary[0].name,1)],extra:line(g.extra[0].name,1)},d,state).blocked)
  })
  test('P3-23 · isoliertes Mittel trägt eigene Menge',()=>{
    for(const name of ['Elektrotherapie','Wärmetherapie mittels Ultraschall']) {
      const r=check({primary:[],extra:line(name,4)})
      assert.ok(!r.blocked)
      assert.equal(r.receipt.qty,4)
    }
    const electro={...changeGroup(order(),group('PN')),extra:line('Elektrostimulation',4)}
    assert.ok(!evaluate(electro,d,state).blocked)
    assert.ok(check({primary:[],extra:electro.extra}).blocked)
    assert.ok(check({primary:[],extra:heat}).blocked)
    assert.ok(check({primary:[],extra:line('Kältetherapie',2)}).blocked)
  })
  test('P3-24 · keine, eine, zwei, drei oder alle Komponenten, einmalige Menge',async t=>{
    const names=[...ex.primary,...ex.extra].map(m=>m.name)
    const o={primary:[],combo:combination}
    for(const n of [0,1,2,3,4,names.length])
      assert.equal(check({...o,parts:names.slice(0,n)}).blocked,n===1||n===2)
    const i=issue({...o,parts:names})
    assert.equal(i.lines[0].title,combination.name+' ('+names.join('; ')+')')
    const draw=await printed(t,i)
    assert.equal(draw.filter(([s])=>s==='6').length,1)
    assert.equal(draw.filter(([,x,y])=>x===0&&y===0).length,3)
  })
  test('P3-25 · numerische Reihenfolge für jedes Kapitel beider Stände',()=>{
    for(const data of regular?[d,regular]:[d]) for(const g of data.groups)
      for(const list of [g.primary,g.extra,g.combo]) {
        const indexes=list.map(m=>m.order)
        assert.deepEqual(indexes,[...indexes].sort((a,b)=>a-b))
      }
    assert.equal(check().primary[0].name,ex.primary[0].name)
  })
  test('P3-37 · eine von zwei Diagnosen, mehrere Genehmigungen und Mittelbezug',()=>{
    const codes:Order['codes']=['M47.93','S82.21']
    const s={...state,approvals:[approval,{...approval,id:'b',group:'WS',codes:['M47.93']}]}
    const result=check({codes},s)
    assert.deepEqual(result.approved.map(a=>a.group),['EX','WS'])
    assert.equal(result.receipt.approval,approval)
    assert.equal(check({codes,extra:heat},s).receipt.approval,undefined)
    assert.equal(check({codes}, {...s,approvals:[{...approval,codes:['S82.21','G55.2']}]}).approved.length,0)
  })
  test('P3-11 · Einzelkorrektur, Summe, Alter, Fallgrenzen und 12 Wochen',()=>{
    const bad=order({primary:[line('KG',7)],extra:{...heat,qty:9}})
    const result=evaluate(bad,d,state)
    assert.ok(result.blocked&&result.messages.some(m=>m.level==='correct'))
    const fixed=correct(bad,result)
    assert.deepEqual([fixed.primary[0].qty,fixed.extra?.qty],[6,6])
    assert.ok(check({primary:[line('KG',4),line('MT',4)]}).blocked)
    const airway=changeGroup(order(),group('AT'))
    assert.equal(evaluate(airway,d,state).orient,18)
    assert.equal(evaluate({...airway,codes:['J47','']},d,state).orient,50)
    assert.equal(check().orient,50)
    assert.equal(check({},{...state,person:{...person,birth:'2008-12-00'}}).orient,ex.orient)
    const s={...state,history:Array.from({length:8},(_,id)=>issue({},String(id)))}
    const excess=check({},s)
    assert.ok(!excess.blocked&&excess.messages.some(m=>m.level==='info'&&m.text.includes('orientierende')))
    for(const qty of [36,37]) assert.equal(check({primary:[line('KG',qty)]},approved).blocked,qty>36)
    const weekly={unit:'einheiten_pro_woche' as const,low:1.5,high:null}
    for(const n of [18,19])
      assert.equal(check({primary:[line('KG',n)],frequency:weekly},approved).blocked,n===19)
    for(const id of ['ST3','DF','NF','QF','SAS','CF','UI1','UI2']) {
      const data=regular??d
      const g=group(id,data)
      if(!g) continue
      const patch={...changeGroup(order({date:january}),g),frequency:weekly}
      const needs=[{...d.needs[0],groups:[id],kind:'LHM' as const,first:'',second:'',months:null,
        region:'',min:null,max:null}]
      const r=evaluate(patch,{...data,needs},state)
      assert.equal(r.limit,['SAS','CF','UI1','UI2'].includes(id)?18:null)
      assert.equal(evaluate({...patch,frequency:null},{...data,needs},state).limit,null)
    }
    const restricted={...approved,approvals:[{...approval,remedies:[]}]}
    for(const patch of [{primary:[line('KMT',13)]},{primary:[],combo:{...combination,qty:13}}])
      assert.ok(check(patch,restricted).messages.some(m=>m.level==='block'&&m.text.includes('max. 12')))
  })
  test('P3-13 · sechs Druckformate, Dezimalstellen und freiwillige Frequenz',()=>{
    assert.equal(frequencyText(order().frequency),'1-3x wöch.')
    for(const [unit,a,b] of [['einheiten_pro_woche','1,5x wöch.','1,5-3x wöch.'],['einheiten_pro_tag','1,5x tägl.','1,5-3x tägl.'],
      ['wochen_zwischen_einheiten','alle 1,5 Wochen','alle 1,5-3 Wochen']] as const) {
      assert.equal(frequencyText({unit,low:1.5,high:null}),a)
      assert.equal(frequencyText({unit,low:1.5,high:3}),b)
      assert.ok(!orderSchema.shape.frequency.safeParse({unit,low:1.55,high:2}).success)
    }
    assert.ok(check({frequency:{unit:'einheiten_pro_woche',low:3,high:2}}).blocked)
    for(const id of ['SAS','CF','UI1','UI2'])
      assert.ok(!check({group:id,frequency:null}).messages.some(m=>m.field==='frequency'))
  })

  test('P3-14 · offene Angabe und genau ein Kreuz für Hausbesuch',async t=>{
    assert.ok(check({visit:null}).receipt.warnings.some(w=>w.includes('Hausbesuch')))
    for(const visit of [true,false]) {
      const draw=await printed(t,issue({visit}))
      assert.deepEqual(draw.filter(([s,x,y])=>s==='X'&&y===386&&x<260).map(([,x])=>x),[visit?180:218])
    }
  })
  test('P3-15 · Therapiebericht anfordern und wieder abwählen',async t=>{
    for(const report of [true,false]) {
      const draw=await printed(t,issue({report}))
      assert.equal(draw.some(([s,x,y])=>s==='X'&&x===27&&y===386),report)
    }
  })
  test('P3-17 · dringlicher Bedarf innerhalb von 14 Tagen',async t=>{
    for(const urgent of [true,false]) {
      const draw=await printed(t,issue({urgent}))
      assert.equal(draw.some(([s,x,y])=>s==='X'&&x===27&&y===410),urgent)
    }
  })
  test('P3-18 · gleichzeitige Treffer, zwei Akutereignisse, KV und Frist',()=>{
    const need={first:'S82-',second:'',groups:['EX'],kind:'BVB' as const,region:'39',note:'Hinweis A',months:6,min:16,max:null}
    const data={...d,needs:[need,{...need,first:'M47.9',note:'Hinweis B'},
      {...need,kind:'LHM' as const,first:'',months:null,region:'',note:''}]}
    const o=order({codes:['S82.21','M47.93']})
    const missing=evaluate(o,data,state)
    assert.deepEqual(missing.events,[0,1])
    assert.equal(missing.receipt.bvb,false)
    assert.ok(missing.receipt.lhm)
    assert.equal(missing.messages.filter(m=>m.text.startsWith('Hinweis ')).length,2)
    const active:Order={...o,acute:['2026-06-15','2026-06-16']}
    assert.ok(evaluate(active,data,state).receipt.bvb)
    assert.ok(!evaluate({...active,acute:['2026-06-15','']},data,state).receipt.bvb)
    assert.ok(!evaluate(o,data,{...state,person:{...person,region:'38'}}).events.length)
    assert.ok(!evaluate(o,data,{...state,person:{...person,birth:'2010-12-00'}}).indications.length)
    assert.ok(evaluate({...active,acute:[january,'']},data,state).blocked)
  })
  test('P3-20 · Ziel und Befund sind optional und erscheinen im Druck',async t=>{
    assert.equal(check({goal:''}).receipt.warnings.length,0)
    const goal='Beweglichkeit verbessern; Befund aus Akte'
    assert.ok((await printed(t,issue({goal}))).some(([s])=>s===goal))
  })
  test('P3-05 · konkrete Warnungen sind übersteuerbar, ausdrückliche Sperren bleiben',()=>{
    const empty=evaluate(fresh(date),d,{...state,person:{...person,card:{}}})
    for(const field of ['identity','group','symptoms','codes','therapy','visit','frequency'])
      assert.ok(empty.messages.some(m=>m.rule==='P3-05'&&m.level==='warn'&&m.field===field))
    assert.ok(!empty.blocked)
    assert.ok(check({primary:[line('KG',0)]}).receipt.warnings.some(w=>w.includes('Menge für KG')))
    assert.ok(check({symptoms:['i']}).blocked)
  })
  test('P3-38 · Anlage 4a, Ersatz, ASV, SKT, Quartal, Zusatzkennzeichen und Aufdruck',async t=>{
    const i=issue({memo:'NICHT DRUCKEN',qualifiers:[{side:'L',certainty:'G'},{side:'',certainty:''}]})
    const rows=personalRows(i.person,i.order)
    assert.deepEqual(rows.map(s=>s.length),Array(7).fill(30))
    assert.ok(rows[0].startsWith('AOK Bayern')&&rows[0].endsWith('72'))
    assert.equal(rows[1],card.Nachname.slice(0,30))
    assert.equal(rows[2].slice(0,21),'Dr. Ingrid Erbprinzessin von und zu der'.slice(0,21))
    assert.equal(rows[2].slice(22),'31.01.10')
    assert.ok(rows[3].endsWith('149-C')&&rows[4].endsWith('04/40'))
    assert.equal(rows[5].slice(23),'3000600')
    assert.equal(rows[6],'391234511 838382202  16.12.26 ')
    const special={...person,card:{...card,Strasse:'',SKT4124:'1234567890123'}}
    const skt=personalRows(special,order({context:{basis:'11',team:'123456789',specialty:''}}))
    assert.ok(skt[3].startsWith('Postfach 120264'))
    assert.equal(skt[5].slice(10,22),'123456789012')
    assert.ok(skt[5].endsWith('11')&&skt[6].startsWith('123456789'))
    assert.ok(check({context:{basis:'01',team:'',specialty:''}}).blocked)
    for(const basis of ['07','17','04','14','06'] as const) assert.ok(check({context:{basis,team:'',specialty:''}}).blocked)
    assert.ok(!check({date:january},{...state,proofs:[date,january]}).receipt.warnings.some(w=>w.includes('Regress')))
    const oldName={...i.person,first:'Anderer',last:'Name'}
    assert.deepEqual(personalRows(oldName,i.order),rows)
    assert.ok(proofValid(person,'2026-12-31')&&!proofValid(person,january))
    assert.ok(check({date:january}).receipt.warnings.some(w=>w.includes('Regress')))
    for(const overlay of [true,false]) {
      const draw=await printed(t,i,overlay)
      for(const row of rows) assert.ok(draw.some(([s,x])=>x===28&&s===row))
      const text=draw.map(([s])=>s).join('\n')
      assert.match(text,/S82\.21 G L/)
      assert.match(text,/TESTDRUCK/)
      assert.match(text,/Hans Topp-Glücklich/)
      assert.doesNotMatch(text,/NICHT DRUCKEN/)
      assert.equal(text.includes('Krankenkasse bzw.'),!overlay)
    }
  })
  test('P3-35 · Preis je Einheit, eigene Preise und Addition von Positionen',()=>{
    assert.equal(check().receipt.cents,6*2121)
    assert.equal(check({prices:{X0501:123}}).receipt.cents,738)
    const ly=group('LY',regular??d)
    const m=ly.primary.find(m=>m.positions.join('+')==='X0205+X0204')!
    const sample=regular??{...d,prices:{X0205:3699,X0204:2357}}
    const o={...changeGroup(order({date:january}),ly),primary:[line(m.name,3)]}
    assert.equal(evaluate(o,sample,state).receipt.cents,(3699+2357)*3)
    assert.equal(evaluate(o,{...sample,prices:{X0205:3699}},state).receipt.cents,null)
  })
  test('P3-34 · alle 16 Filterkriterien, kombinierte Auswahl und Summen',()=>{
    const i=issue({codes:['S82.21','M47.93'],primary:[line('KG',3),line('MT',3)],extra:heat})
    const combo=issue({primary:[],combo:combination,parts:['KG','MT',heat.name]},'combo')
    const rows=[i,combo]
    const f:Selection={Von:date,Bis:date}
    assert.equal(filters.length,15)
    for(const key of filters) {
      const target=key==='Kombination'?combo:i
      const value=columns(target)[key]
      assert.ok(value)
      assert.ok(select(rows,{[key]:value}).includes(target))
      assert.equal(select(rows,{[key]:'unbekannt'}).length,0)
      if(key!=='Kombination') f[key]=value
    }
    assert.deepEqual(select(rows,f),[i])
    assert.deepEqual(select(rows,{Vorrangig:'KG',ICD:'M47.93'}),[i])
    assert.deepEqual(select(rows,{Ergänzend:heat.name}),[i])
    assert.equal(select(rows,{Von:january}).length,0)
    assert.deepEqual(totals(rows),{qty:12,cents:19392+6*5050})
    assert.equal(totals([{...i,cents:null}]).cents,null)
  })
  test('P3-36 · Auswahl, Stornodatum, Notizen und sichere UTF-8-Felder',()=>{
    const i=issue({memo:' =1+1',goal:'Übung "Hand"; Ziel'})
    const canceled={...i,id:'storno',canceled:january}
    const text=csv([i,canceled])
    assert.ok(text.startsWith('\uFEFF')&&text.includes('"Stornodatum"')&&text.includes(january))
    assert.ok(text.includes('"Übung ""Hand""; Ziel"')&&text.includes('"\u0027 =1+1"'))
    assert.ok(!csv(select([i,canceled],{})).includes('"storno"'))
    const documented=csv([{...i,approval,order:{...i.order,context:{basis:'01',team:'001234567',specialty:''}}}])
    for(const value of ['001234567',approval.note,approval.carrier,approval.codes[0]]) assert.ok(documented.includes('"'+value+'"'))
    assert.ok(text.includes('"00"')&&text.includes('"X0501"'))
  })
}
