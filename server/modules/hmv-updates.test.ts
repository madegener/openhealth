import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {calendarDate} from '../../shared/dates.js'
import {preferences} from '../../shared/hmv/preferences.js'
import {orderSchema,type Catalog} from '../../shared/hmv/model.js'
import {catalogOn,releaseOn,updateStatus} from './hmv-updates.js'

function storage(t:TestContext) {
  const dir=mkdtempSync(join(tmpdir(),'hmv-updates-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'catalogs'))
  function write(releases:unknown[]) {
    writeFileSync(join(dir,'index.json'),JSON.stringify({format:1,checkedAt:'2026-12-10T12:00:00Z',releases}))
  }
  function put(from:string,until:string,price:number) {
    const raw=JSON.stringify({profile:'Test',validFrom:from,validUntil:until,tariff:'Stand '+price,versions:{},
      groups:[{}],needs:[{}],icd:{A:'Test'},carriers:{iks:{}},blank:[{}],prices:{X0501:price}})
    const hash=createHash('sha256').update(raw).digest('hex')
    writeFileSync(join(dir,'catalogs',hash+'.json'),raw)
    return {from,until,hash}
  }
  return {dir,write,put}
}

test('Berliner Mitternacht · Jahreswechsel, Quartalswechsel in Sommerzeit und Lücke',t=>{
  const {dir,write,put}=storage(t)
  write([put('2026-10-01','2026-12-31',2900),put('2027-01-01','2027-03-31',3047),
    put('2027-04-01','2027-06-30',3100),put('2027-07-02','2027-09-30',3200)])
  const price=(utc:string)=>catalogOn(dir,calendarDate(new Date(utc))).prices.X0501
  assert.equal(price('2026-12-31T22:59:59Z'),2900)
  assert.equal(price('2026-12-31T23:00:00Z'),3047)
  assert.equal(price('2027-03-31T21:59:59Z'),3047)
  assert.equal(price('2027-03-31T22:00:00Z'),3100)
  assert.equal(price('2027-06-30T21:59:59Z'),3100)
  for(const date of ['2026-09-30','2027-07-01','2027-10-01']) assert.throws(()=>releaseOn(dir,date),/P2-01/)
})

test('Berichtigungen gelten sofort, veraltete Bestätigung und falsche Prüfsumme scheitern',t=>{
  const {dir,write,put}=storage(t)
  const day='2028-02-29'
  const first=put(day,day,3100),second=put(day,day,3200)
  write([first])
  assert.equal(catalogOn(dir,day).version,first.hash)
  write([second])
  assert.throws(()=>catalogOn(dir,day,first.hash),/geändert/)
  assert.equal(catalogOn(dir,day,second.hash).prices.X0501,3200)
  writeFileSync(join(dir,'catalogs',second.hash+'.json'),'{}')
  assert.throws(()=>catalogOn(dir,day),/beschädigt/)
})

test('Kein Rückfall auf Prüf- oder Nachbarstand bei defektem bzw. überlappendem Index',t=>{
  const {dir,write,put}=storage(t)
  assert.deepEqual(updateStatus(dir).releases,[])
  const r=put('2027-01-01','2027-03-31',3000)
  for(const rows of [[r,r],[{...r,hash:'../fremd'}],[{...r,until:'2027-02-29'}],[{...r,until:'2026-12-31'}]]) {
    write(rows)
    assert.equal(updateStatus(dir).ok,false)
    assert.throws(()=>catalogOn(dir,r.from),/P2-01/)
  }
  write([{...r,until:'2027-04-01'}])
  assert.throws(()=>catalogOn(dir,r.from),/beschädigt/)
  write([r])
  writeFileSync(join(dir,'status.json'),JSON.stringify({ok:false,lastAttempt:'2027-01-03T08:00:00Z'}))
  assert.equal(updateStatus(dir).ok,false)
  assert.equal(catalogOn(dir,r.until).version,r.hash)
})

test('Eigene Preise nur bei Tarifwechsel abfragen und entfallene Positionen verwerfen',()=>{
  const data:Catalog={profile:'Q2',tariff:'A',prices:{X0501:3000,'20501':1000},groups:[],needs:[],icd:{},blank:[],versions:{}}
  const saved=JSON.stringify({tariff:'A',rates:{X0501:2800,X9999:10,'20501':0}})
  assert.equal(preferences(saved,data).ask,false)
  const changed=preferences(saved,{...data,tariff:'B'})
  assert.equal(changed.ask,true)
  assert.deepEqual(changed.prefs.rates,{X0501:2800,'20501':0})
  assert.equal(orderSchema.shape.prices.safeParse({'*0001':1}).success,false)
})
