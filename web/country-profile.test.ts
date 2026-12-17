// SPDX-License-Identifier: AGPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {checkUpgrade,countrySchema,formatAddress,formatNumber,parseProfile,regionalId,regionAt,
  responsibilities,ruleFor,type CountryProfile} from '../shared/country-profile.js'

const load=(name:string)=>JSON.parse(readFileSync('docs/examples/country/'+name+'.json','utf8'))
const profile=(name:string)=>parseProfile(load(name))
const de=profile('de-1.1.0'),xz=profile('xz-1.1.0')

test('Landesvertrag · eine Zuständigkeit je Gegenstand und sechs geprüfte Beispieldateien',()=>{
  assert.deepEqual(responsibilities.map(r=>[r.topic,r.owner]),
    [['Termin','Kern'],['Leistungsbeleg','Fachmodul'],['Regionale Kennung','Landesmodul']])
  assert.deepEqual(load('country.schema'),z.toJSONSchema(countrySchema))
  for(const key of ['de','xz']){
    const old=profile(key+'-1.0.0'),current=profile(key+'-1.1.0'),fix=profile(key+'-1.1.1')
    checkUpgrade(old,current)
    checkUpgrade(current,fix)
    assert.deepEqual(fix.rules,current.rules)
    assert.deepEqual(fix.tests,current.tests)
    assert.notEqual(fix.labels.de.regionalId,current.labels.de.regionalId)
    assert.equal(fix.maintenance.team,key==='de'?'Team A':'Team C')
    for(const edition of [old,current,fix]){
      assert.deepEqual(edition.permissions,[])
      assert.deepEqual(edition.dependencies,[])
      for(const row of edition.tests){
        const {code,version}=ruleFor(edition,row.day)
        assert.deepEqual({code,version},{code:row.code,version:row.version})
      }
    }
  }
})

test('Region · Sprache ändert weder Uhrzeit noch Zahl, Anschrift, Kennung oder Regel',()=>{
  const iso='2027-01-15T09:00:00.000Z'
  const source={street:'Musterweg',house:'5',postalCode:'01234',city:'Testort'}
  const render=(p:CountryProfile,lang:'de'|'en')=>{
    const time=regionAt(p,iso)
    return {labels:p.labels[lang],facts:{iso,minutes:30,time,rule:ruleFor(p,time.day),
      id:regionalId(p,'0042'),address:formatAddress(p,source),number:formatNumber(p,30)}}
  }
  for(const p of [de,xz]){
    assert.notDeepEqual(render(p,'en').labels,render(p,'de').labels)
    assert.deepEqual(render(p,'en').facts,render(p,'de').facts)
  }
  assert.deepEqual(render(de,'de').facts,{iso,minutes:30,time:{day:'2027-01-15',date:'15.01.2027',time:'10:00'},
    rule:de.rules[1],id:'DE-0042',address:'Musterweg 5, 01234 Testort',number:'30,00'})
  assert.deepEqual(render(xz,'de').facts,{iso,minutes:30,time:{day:'2027-01-15',date:'2027-01-15',time:'09:00'},
    rule:xz.rules[1],id:'XZ-0042',address:'5 Musterweg, Testort 01234',number:'30.00'})
  assert.equal(formatNumber(de,35.05),'35,05')
  assert.throws(()=>formatNumber(xz,35.005))
  assert.throws(()=>formatNumber(de,NaN))
  assert.throws(()=>regionalId(de,'DE-0042'))
  assert.throws(()=>regionAt(xz,'2027-02-29T05:30:00Z'))
  assert.throws(()=>regionAt(xz,'2027-01-14T23:15:00'))
})

test('Geltungszeitraum · lokale Mitternacht, offenes Ende und Zeitumstellung werden getrennt geprüft',()=>{
  const utc='2027-01-14T23:30:00Z'
  assert.equal(ruleFor(de,regionAt(de,utc).day).code,'DE-B')
  assert.equal(ruleFor(xz,regionAt(xz,utc).day).code,'XZ-1')
  assert.equal(ruleFor(de,'2027-01-14').code,'DE-A')
  assert.equal(ruleFor(de,'2027-01-15').code,'DE-B')
  assert.equal(ruleFor(de,'2028-02-29').code,'DE-B')
  assert.throws(()=>ruleFor(de,'2027-02-29'))
  assert.throws(()=>ruleFor(de,'2025-12-31'))
  const old=profile('de-1.0.0')
  assert.throws(()=>ruleFor(old,'2027-01-15'))
  assert.deepEqual(ruleFor(old,'2027-01-14'),ruleFor(de,'2027-01-14'))
  assert.equal(regionAt(de,'2027-03-28T00:59:00Z').time,'01:59')
  assert.equal(regionAt(de,'2027-03-28T01:00:00Z').time,'03:00')
  assert.equal(regionAt(xz,'2027-03-28T01:00:00Z').time,'01:00')
})

test('Landesprofil · feste Datengrenze, Rechte, ungültige Zeitzone und unbrauchbare Prüffälle',()=>{
  for(const value of [null,{},[],{...de,synthetic:false},{...de,apiVersion:2},
    {...de,script:'Test'},{...de,permissions:['entries:read']},{...de,dependencies:['appointment']},
    {...de,labels:{...de.labels,en:{...de.labels.en,x:'Test'}}},{...de,name:'Test\u202eabc'},
    {...de,maintenance:{...de.maintenance,contact:'team-a@example.org'}},{...de,timeZone:'Mars/Unknown'},
    {...de,tests:[]},{...de,tests:[...de.tests,de.tests[0]]},{...de,tests:de.tests.slice(1)},
    {...de,tests:de.tests.filter(t=>t.day!=='2027-01-14')},
    {...de,tests:de.tests.map(t=>({...t,code:'DE-C'}))},
    {...de,tests:[...de.tests,{day:'2025-12-31',version:'1.0.0',code:'DE-A'}]},
    {...de,rules:[]},{...de,rules:de.rules.slice().reverse()},
    {...de,rules:[de.rules[0],{...de.rules[1],id:'andere-regel'}]},
    {...de,rules:[de.rules[0],{...de.rules[1],from:'2027-01-16'}]},
    {...de,rules:[{...de.rules[0],until:'2027-01-16'},de.rules[1]]},
    {...de,rules:[{...de.rules[0],until:'2027-02-29'},de.rules[1]]},
    {...de,rules:[{...de.rules[0],until:null},de.rules[1]]},
  ])assert.throws(()=>parseProfile(value),/Landesmodul/)
})

test('Folgefassung · frühere Belege und Prüffälle bleiben trotz Paket- und Pflegewechsel unverändert',()=>{
  const fix=profile('xz-1.1.1')
  assert.throws(()=>checkUpgrade(de,fix),/Modulkennung/)
  assert.throws(()=>checkUpgrade(fix,xz),/neuer/)
  assert.throws(()=>checkUpgrade(fix,fix),/neuer/)
  assert.throws(()=>checkUpgrade(xz,{...fix,prefix:'AX'}),/rückwirkend/)
  assert.throws(()=>checkUpgrade(xz,{...fix,timeZone:'Europe/Berlin'}),/rückwirkend/)
  assert.throws(()=>checkUpgrade(xz,{...fix,rules:[{...fix.rules[0],source:'Andere Tafel'},fix.rules[1]]}),/rückwirkend/)
  assert.throws(()=>checkUpgrade(xz,{...fix,tests:fix.tests.slice(0,-1)}),/Prüffälle/)
  assert.throws(()=>checkUpgrade(xz,{...fix,maintenance:{...fix.maintenance,until:'2027-04-30'}}),/Pflegefrist/)
  assert.throws(()=>checkUpgrade(profile('xz-1.0.0'),{...xz,version:'1.0.1'}),/Korrektur/)
  assert.doesNotThrow(()=>checkUpgrade({...xz,version:'1.9.9'},{...fix,version:'1.10.0'}))
})
