import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fieldsFor,initialValues,issues,readDraft,saveDraft,schemaExample,variant,type DmpProfile,type DmpField} from '../shared/dmp'

const profile:DmpProfile={id:'E1',name:'Probe',code:'EDMP_DIABETES1_EE',date:'2024-12-31',version:'5.08',
  sample:'Test',schema:'Test.xsd',header:'<clinical_document_header/>',
  groups:[{name:'Größe & Befund',observations:[
    {name:'Größe',fields:[{tag:'Ergebniswert',unit:'m',example:'1.80'}],children:[]},
    {name:'Befund',fields:[{tag:'Ergebnistext',example:'A',options:['A']}],children:[
      {name:'Schulung',fields:[{tag:'Ergebnistext',example:'Nein',options:['Ja','Nein','< "Ä"']}],children:[]}
    ]},
    {name:'Datum',fields:[{tag:'Zeitpunkt_dttm',example:'2024-02-29'}],children:[]}
  ]}]}
const fields=fieldsFor(profile)
const values=initialValues(fields,true)

test('DMP · unvollständige Angaben, Datumsgrenzen, geschachtelte Werte und Latin-9',()=>{
  assert.equal(fields[2].name,'Befund › Schulung')
  assert.deepEqual(initialValues(fields),['','A','',''])
  for(const date of ['2023-02-29','2024-13-02','2025-01-01','2024-02-30','0000-01-01'])
    assert.throws(()=>schemaExample(profile,['1.8','A','Ja',date]),/Offene/)
  assert.throws(()=>schemaExample(profile,['1.806','A','Ja','2024-01-01']),/Offene/)
  assert.throws(()=>schemaExample(profile,['1.8','A','Nein']),/Feldanzahl/)
  const xml=new TextDecoder('iso-8859-15').decode(schemaExample(profile,['1,7','A','< "Ä"','2024-12-31']))
  assert.match(xml,/Größe &amp; Befund/)
  assert.match(xml,/V="1.70" U="m"/)
  assert.match(xml,/&lt; &quot;Ä&quot;/)
  assert.equal(variant('EHKS_D_EV'),'Dermatologie · Ergänzende Verträge')
  assert.equal(variant('DMP_BRK_EF'),'Folgedokumentation')
})

test('DMP · Entwürfe strikt an Prüflabor, Profilstand, Felder und feste Angaben binden',()=>{
  const text=saveDraft(profile,values)
  const draft=JSON.parse(text)
  assert.deepEqual(readDraft([profile],text).values,values)
  for(const patch of [{code:'EHKS_D'},{profileHash:'alt'},{header:'x'},{values:[]},{values:['1.8','B','Nein','']},
    {values:['1','A','<script>','']},{values:['Name','A','Ja','']},{values:['1','A','Nein','Freitext']}])
    assert.throws(()=>readDraft([profile],JSON.stringify({...draft,...patch})))
})

const numeric=(name:string,index=0,example='1',unit=''):DmpField=>({name,index,tag:'Ergebniswert',unit,group:0,example,fixed:false})
test('E1–E14 · Grenzwerte und Dezimalformate in den gewählten Beispielvarianten',()=>{
  for(const [name,example,min,max,over,unit] of [
    ['Körpergröße','1.80','0','2,50','2.51'],['Körpergewicht','080','000','500','501'],
    ['Blutdruck systolisch','130','50','300','301'],['Blutdruck diastolisch','80','30','180','181'],
    ['HbA1c','12.3','0','21,0','21.1'],['eGFR','12','0','200','201'],
    ['BMI-SDS','1.18','-3,00','6,00','6.01','Anzahl'],['CPG Item 5','1','0','10','11'],
    ['LDL-Cholesterin','128','0','999','1000'],['PHQ-9 Summenwert','8','0','27','28'],
    ['Aktueller FEV1-Wert','110.0','1','299,9','300'],['DAS-28-Wert','4.1','0','9,9','10'],
    ['Tumordurchmesser','999,9','0,1','999,9','1000','mm'],['Stürze','1','0','99','100','{Anzahl}']
  ]) {
    const check=(v:string)=>issues([numeric(name,0,example,unit)],[v],profile.date)[0]
    for(const v of [min,max]) assert.equal(check(v),'',name+' '+v)
    for(const v of ['-3.01',over,'-1e1','<0','1..0',String(Number(min.replace(',','.'))-1)]) assert.ok(check(v),name+' '+v)
  }
  const bp=[numeric('Blutdruck systolisch'),numeric('Blutdruck diastolisch',1)]
  assert.ok(issues(bp,['90','90'],profile.date)[1])
  assert.deepEqual(issues(bp,['91','90'],profile.date),['',''])
})

test('E14 · negative Verdachtsdiagnose mit positivem Einzelbefund nur im selben Abschnitt beanstanden',()=>{
  const pair=['Verdachtsdiagnose','Malignes Melanom'].map((name,index):DmpField=>({
    name,index,group:1,tag:'Ergebnistext',options:['Ja','Nein'],example:'Ja',fixed:false
  }))
  assert.ok(issues(pair,['Nein','Ja'],profile.date)[0])
  pair[1].group=2
  assert.deepEqual(issues(pair,['Nein','Ja'],profile.date),['',''])
})
