import type {ModuleManifest} from './modules.js'
import type {Trigger} from './practice.js'

export type ProfileItem=
  | {kind:'module',id:string,version:string,sha256:string}
  | {kind:'form',manifest:ModuleManifest}
  | {kind:'template',name:string,text:string}
  | {kind:'rule',name:string,title:string,event:Trigger,delay:number,active:false}

export interface PracticeProfile {
  format:'openhealth-profile'
  version:1
  items:ProfileItem[]
}
export interface ProfileSource {
  id:string
  item:ProfileItem
}
export interface ProfileMapping {room?:string,role?:string}
export interface ProfilePreview {
  profile:PracticeProfile
  rows:{status:'new'|'same'|'conflict',detail:string}[]
  rooms:string[]
  roles:{id:string,name:string}[]
  token?:string
  sha256:string
}
export const profileLimit=192*1024
export const profileKinds={module:'Modul',form:'Leerformular',template:'Vorlage',rule:'Pausierte Regel'}
export function profileLabel(item:ProfileItem) {
  return item.kind==='module'?item.id+' · '+item.version:
    item.kind==='form'?item.manifest.name+' · '+item.manifest.version:item.name
}
export function profileText(item:ProfileItem) {
  return item.kind==='template'?item.text:item.kind==='rule'?item.title:''
}
