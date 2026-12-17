import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {authoringRequest} from './authoring.js'
import {remedyCommand} from './modules/remedies.js'
import {reservationRequest} from './modules/reservations.js'
import {contract} from './recovery.js'

const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
test('API v1 · Platzvergabe, Heilmittel und Entwürfe entsprechen den veröffentlichten Schemata',()=>{
  const api=read('server/openapi-lab.json')
  assert.deepEqual(api.components.schemas.ReviewCommand,z.toJSONSchema(remedyCommand))
  assert.deepEqual(api.components.schemas.Blueprint,z.toJSONSchema(authoringRequest))
  assert.deepEqual(read('server/openapi-reservations.json').components.schemas.ReservationRequest,z.toJSONSchema(reservationRequest))
  const ids=new Set(contract().permissions.map(p=>p.id))
  for(const name of ['lab','documents','reservations','portfolio','network','household']) {
    const file=read('server/openapi-'+name+'.json')
    for(const [,object] of Object.entries(file.paths)) {
      for(const [method,detail] of Object.entries(object as Record<string,{'x-required-permissions'?:string[]}>)) {
        if(method==='parameters') continue
        for(const right of detail['x-required-permissions'] ?? []) assert.ok(ids.has(right),right)
      }
    }
    for(const ref of JSON.stringify(file).matchAll(/"\$ref":"([^"]+)"/g)) {
      const [source,pointer]=ref[1].split('#')
      let schema=source?read('server/'+source):file
      for(const field of pointer?.split('/').slice(1)??[]) schema=schema[field.replaceAll('~1','/').replaceAll('~0','~')]
      assert.ok(schema,ref[1])
    }
  }
})

test('Labor · alle sechs neuen Module verlangen einzeln vergebene Rechte',()=>{
  const {permissions,modules}=contract()
  for(const id of ['remedies','occupational-therapy','speech-therapy','family-care','ophthalmology','naturopathy']) {
    assert.ok(modules.find(m=>m.id===id))
    const rights=permissions.filter(p=>p.id.startsWith(id+'.'))
    assert.ok(rights.length>=2 && rights.every(p=>p.explicitAccess))
  }
})
