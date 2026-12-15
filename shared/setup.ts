import {can} from './access.js'
import type {ModuleInfo} from './modules.js'
import type {Practice} from './practice.js'
import {appointmentTypes,type User} from './types.js'

const management=['core.users.manage','core.roles.manage','core.practice.manage','core.modules.install','core.sessions.manage']
export const setupOwner=(actor:User)=>!!actor.roles?.includes('admin') && !actor.teamOnly && !actor.coverageOnly &&
  management.every(right=>can(actor,right))

export type SetupRole='reception'|'practitioner'
export type SetupStep='practice'|'team'|'roles'|'modules'|'trial'
export interface SetupState {
  practice:Pick<Practice,'locations'|'revision'>
  users:User[]
  modules:Pick<ModuleInfo,'id'|'name'|'version'|'installed'|'active'>[]
}
export interface SetupExample {
  reception:string
  practitioner:string
  room:string
  type:string
}
export interface SetupCheck {label:string,ok:boolean}
const check=(label:string,ok:boolean):SetupCheck=>({label,ok})
const rooms=(state:SetupState)=>state.practice.locations.flatMap(location=>location.rooms)
const isLinked=(u:User)=>u.active && !!u.keycloakId

// A simulation of a synthetic case in the selected person's assigned scope.
// Never grant access based on this helper or infer it from a role label.
function roleChecks(u:User,role:SetupRole) {
  const has=(p:string)=>can(u,p)
  const base=[
    check('Konto aktiv und mit einer Identität verknüpft',isLinked(u)),
    check('Keine Konten-, Rollen-, Sitzungs-, Praxis- oder Modulverwaltung',!management.some(has)),
    check('Stammdaten und Kalender lesen',has('core.patients.read') && has('core.calendar.read')),
  ]
  if(role==='reception') return [...base,
    check('Termine anlegen und ändern',has('core.calendar.manage')),
    check('Keine Akteneinträge oder Dokumente öffnen',!u.permissions?.some(p=>
      p.startsWith('core.records.') || p.startsWith('core.documents.') || p==='core.ai.use' || p==='core.export.run')),
  ]
  return [...base,
    check('Als behandelnde Person einplanbar',u.canTreat===true),
    check('Behandlung lesen und dokumentieren',has('core.records.read') && has('core.records.write')),
  ]
}

export function setupStatus(state:SetupState) {
  const count=rooms(state).length
  const suitable=(role:SetupRole)=>state.users.filter(u=>roleChecks(u,role).every(item=>item.ok))
  const reception=suitable('reception')
  const practitioner=suitable('practitioner')
  const pair=reception.some(a=>practitioner.some(b=>a.id!==b.id && a.keycloakId!==b.keycloakId))
  const active=state.modules.filter(m=>m.active)
  const resume:SetupStep=!state.practice.revision || !count?'practice':!pair?'team':!active.length?'modules':'trial'
  return {count,active,reception,practitioner,resume}
}

export function setupTrial(state:SetupState,example:SetupExample,role:SetupRole):SetupCheck[] {
  const front=state.users.find(u=>u.id===example.reception)
  const clinician=state.users.find(u=>u.id===example.practitioner)
  const account=role==='reception'?front:clinician
  return [
    check('Gespeicherter Praxisraum',state.practice.revision>0 && rooms(state).includes(example.room)),
    check('Gültige Terminart',appointmentTypes.some(t=>t===example.type)),
    check('Zwei getrennte aktive Zugänge',!!front && !!clinician && isLinked(front) && isLinked(clinician) &&
      front.id!==clinician.id && front.keycloakId!==clinician.keycloakId),
    ...(account?roleChecks(account,role):[check('Passendes Konto auswählen',false)]),
  ]
}

// A result stays valid only for the configuration that was actually shown.
// Compare in memory. Do not retain account identifiers in browser storage.
export function setupChanged(before:SetupState,after:SetupState,example:SetupExample) {
  const relevant=(state:SetupState)=>JSON.stringify([
    state.practice.revision,
    state.modules.map(m=>[m.id,m.version,m.installed,m.active]),
    [example.reception,example.practitioner].map(id=>{
      const u=state.users.find(item=>item.id===id)
      return u && [u.id,u.name,u.email,u.keycloakId,u.active,u.roles,u.permissions,u.teamOnly,u.coverageOnly,u.canTreat]
    }),
  ])
  return relevant(before)!==relevant(after)
}
