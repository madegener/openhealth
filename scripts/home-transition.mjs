// SPDX-License-Identifier: AGPL-3.0-only
// Optional cross-version rehearsal against the old synthetic distribution.
// Pass only the directory of the extracted public 6.0 exercise, never a personal file.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {openFolder,seal} from '../shared/portfolio-lock.ts'
import {loadReceipt} from '../shared/portfolio.ts'
import {accept,newQuestion,response,sendQuestion} from '../shared/home-conversation.ts'
import {exampleDiary} from '../shared/home-diary.ts'
import {networkPractice,question,answer} from '../server/home-network-fixture.ts'
import {snapshotTransaction} from '../server/helpers.ts'
import {verifyAudit} from '../server/audit-chain.ts'
import {rotate} from '../server/rotation.ts'
import {withLab,restorePractice} from '../server/recovery-fixture.ts'
import {servePool} from '../server/testing.ts'
import {testProvider} from '../server/test-provider.ts'
import {networkRoute} from '../shared/home-network.ts'

test('Praxiswechsel 6.0 → Home 7.0 · alter Beleg, getrennte Daten, Praxis-Schlüsselwechsel und Wiederanlauf',t=>withLab(t,exercise))

async function exercise(t,lab){
  const dir=process.env.HOME_LEGACY_KIT
  assert.ok(dir,'HOME_LEGACY_KIT muss auf die entpackte synthetische 6.0-Übung zeigen.')
  const read=path=>readFile(join(dir,path),'utf8')
  const password='Maja-Testmappe-6'
  const legacy=await openFolder(await read('Maja.ohmappe'),password)
  assert.equal(legacy.folder.copies.length,5)
  assert.equal(legacy.folder.history.length,1)
  assert.equal(legacy.folder.diary.entries.length,0)
  const folder=loadReceipt(legacy.folder,JSON.parse(await read('Empfang/Beleg-2.json')))
  assert.ok(folder.history[0].receipt.documents.every(d=>d.status==='accepted'))
  const plan=version=>folder.copies.find(c=>c.item.kind==='plan'&&c.item.version===version).item.id
  folder.diary=exampleDiary({old:plan(1),plan:plan(2)})
  folder.conversation.questions=[question,'Privat B','Privat C'].map(newQuestion)
  const p=await networkPractice(t,'Praxis West')
  const reader=await fetch(new URL('/unterlagen.html',p.url))
  assert.equal(reader.status,200)
  assert.match(reader.headers.get('content-disposition'),/^attachment/)
  assert.deepEqual(Buffer.from(await reader.arrayBuffer()),await readFile('dist/client/unterlagen.html'))
  const {ticket,code}=await p.invite()
  const sent=await sendQuestion(folder.conversation,folder.copies,[{id:folder.conversation.questions[0].id}],ticket,code)
  const {file}=sent
  const receipt=await p.send({file})
  folder.conversation=await accept(sent.state,receipt.file)
  await p.call(p.network,{id:ticket.id,revision:2,action:'answer',confirmed:true,answer})
  const reply=await p.send({file})
  const before=process.env.OPENHEALTH_DATA_KEY
  t.after(()=>{process.env.OPENHEALTH_DATA_KEY=before})
  const next=randomBytes(32).toString('hex')
  assert.equal((await rotate(p.pool,{next})).status,'complete')
  process.env.OPENHEALTH_DATA_KEY=next
  assert.deepEqual(await p.send({file}),reply)
  const saved=await seal(folder,legacy.lock)
  const personal=(await openFolder(saved,password)).folder
  assert.deepEqual(personal,folder)
  const confirmed=await accept(personal.conversation,reply.file)
  const x=confirmed.exchanges[0]
  assert.equal((await response(x,x.receipt)).answer.text,answer.text)
  // Rotation invalidates sessions. Create a fresh one before the snapshot.
  const source=await servePool(t,p.pool,testProvider,true)
  const prior=await source.login()
  await restorePractice(lab,{pool:p.pool,identity:testProvider,director:p.user},async pool=>{
    const target=await servePool(t,pool,testProvider,true)
    const endpoint=target.url+p.network
    const old=await fetch(endpoint,{headers:prior})
    assert.equal(old.status,401)
    const expired=await fetch(new URL(target.url).origin+networkRoute,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({file})})
    assert.equal(expired.status,410)
    const session=await target.login()
    const result=await fetch(endpoint,{headers:session})
    assert.equal(result.status,200)
    const view=await result.json()
    assert.equal(view.threads.length,1)
    const [thread]=view.threads
    assert.equal(thread.status,'recovered')
    assert.equal(thread.incoming.question,question)
    assert.equal(thread.incoming.answer.text,answer.text)
    assert.equal(thread.incoming.recorded,false)
    assert.ok(!JSON.stringify(view).includes(code))
    assert.ok((await snapshotTransaction(pool,db=>verifyAudit(db))).ok)
  })
  assert.deepEqual((await openFolder(await seal({...personal,conversation:confirmed},legacy.lock),password)).folder.history,folder.history)
}
