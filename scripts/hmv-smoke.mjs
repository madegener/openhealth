import {existsSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {testServer} from '../server/testing.ts'

if(existsSync((process.env.HMV_DATA_DIR||'tmp/hmv')+'/catalog.json')) {
  await import('./hmv-browser.mjs')
} else {
  test('Muster 13 ohne Prüfbestand bleibt gesperrt',async t=>{
    process.env.SEED_DEMO='true'
    const {url,login}=await testServer(t)
    const headers=await login()
    for(const action of ['install','activate']) {
      const res=await fetch(url+'/modules/hmv/'+action,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'})
      assert.ok(res.ok)
    }
    assert.equal((await fetch(url+'/modules/hmv/catalog',{headers})).status,409)
  })
}
