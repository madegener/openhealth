import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setupChanged,setupOwner,setupStatus,setupTrial,type SetupState} from '../shared/setup'
import type {User} from '../shared/types'

const account=(id:string,permissions:string[]):User=>({
  id,keycloakId:'account-'+id,name:id,role:'custom',roles:['custom'],email:id+'@example.invalid',active:true,permissions,
})
const base=['core.patients.read','core.calendar.read']
const front=account('a',[...base,'core.calendar.manage'])
const treatment={...account('b',[...base,'core.records.read','core.records.write']),canTreat:true}
const owner={...account('c',['core.users.manage','core.roles.manage','core.practice.manage','core.modules.install','core.sessions.manage']),roles:['admin']}
const state:SetupState={practice:{revision:1,locations:[{name:'Nord',address:'',rooms:['A','B']}]},users:[front,treatment,owner],modules:[]}
const choice={reception:'a',practitioner:'b',room:'B',type:'Behandlung'}

test('Einrichtung · Zugang nur für die Leitung und Fortsetzung aus bereits gespeicherten Angaben',()=>{
  assert.equal(setupOwner(owner),true)
  for(const actor of [front,treatment,{...owner,active:false},{...owner,teamOnly:true},{...owner,coverageOnly:true},{...owner,roles:['technical']}]){
    assert.equal(setupOwner(actor),false)
  }
  assert.equal(setupStatus({...state,practice:{...state.practice,revision:0}}).resume,'practice')
  assert.equal(setupStatus({...state,users:[front,owner]}).resume,'team')
  assert.equal(setupStatus({...state,users:[front,{...treatment,keycloakId:null}]}).resume,'team')
  assert.equal(setupStatus(state).resume,'modules')
  assert.equal(setupStatus({...state,modules:[{id:'m',name:'Probe',version:'1',installed:true,active:true}]}).resume,'trial')
})

test('Einrichtung · Rollenprobe verwendet effektive Rechte und getrennte, aktive Identitäten',()=>{
  for(const role of ['reception','practitioner'] as const) {
    assert.ok(setupTrial(state,choice,role).every(c=>c.ok))
    for(const patch of [{reception:'b'},{type:'Unbekannt'},{room:'C'},{practitioner:'fehlt'}]) {
      assert.ok(setupTrial(state,{...choice,...patch},role).some(c=>!c.ok))
    }
  }
  for(const u of [{...front,active:false},{...front,keycloakId:treatment.keycloakId},{...front,permissions:base},
    {...front,permissions:[...front.permissions!,'core.records.read']},{...front,permissions:[...front.permissions!,'core.roles.manage']}]) {
    const changed={...state,users:[u,treatment]}
    assert.ok(setupChanged(state,changed,choice))
    assert.ok(setupTrial(changed,choice,'reception').some(c=>!c.ok))
  }
  assert.ok(setupTrial({...state,users:[front,{...treatment,canTreat:false}]},choice,'practitioner').some(c=>!c.ok))
  assert.ok(setupChanged(state,{...state,practice:{...state.practice,revision:2}},choice))
  assert.equal(setupChanged(state,structuredClone(state),choice),false)
})
